import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PaymentStatus, UserRole, UserStatus } from 'src/generated/prisma/enums';
import { PrismaService } from 'src/infrastructures/prisma/prisma.service';
import { SolanaAnchorService } from 'src/infrastructures/solana/solana-anchor.service';

const defaultPromptTemplates = [
  {
    certificateType: 'HSK',
    displayName: 'HSK Certificate',
    promptText: `You are extracting data from an HSK Chinese proficiency certificate.

Return ONLY valid JSON. Do not include markdown.
Return this object shape:
{
  "certificate_type": "HSK",
  "structured_data": {
    "certificate_type": "HSK",
    "level": number or null,
    "candidate_name": string or null,
    "gender": string or null,
    "nationality": string or null,
    "test_date": "YYYY-MM-DD" or null,
    "candidate_no": string or null,
    "admission_ticket_no": string or null,
    "scores": {
      "listening": number or null,
      "reading": number or null,
      "total": number or null
    },
    "passing_score": number or null,
    "issue_country": string or null,
    "issue_city": string or null,
    "validity_years": number or null,
    "qr_code": string or null,
    "director": string or null,
    "issuing_organization": string or null
  },
  "core_fields": {
    "candidateFullName": {"value": string, "confidence": number},
    "candidateCode": {"value": string, "confidence": number},
    "certificateName": {"value": string, "confidence": number},
    "certificateCode": {"value": string, "confidence": number},
    "issuerName": {"value": string, "confidence": number},
    "issueDate": {"value": "YYYY-MM-DD", "confidence": number},
    "score": {"value": string, "confidence": number}
  }
}

Rules:
- candidateCode should prefer candidate_no / No. if available.
- certificateCode should prefer admission_ticket_no if available.
- certificateName should be "HSK Level <level>" when level is present.
- score should be the total score when present.
- Extract only information present in OCR text. Do not invent missing values.
- Normalize dates to YYYY-MM-DD when possible.
- Use null for unknown structured_data values. Omit unknown core_fields.

OCR text:
{{OCR_TEXT}}`,
  },
  {
    certificateType: 'TOEIC',
    displayName: 'TOEIC Certificate',
    promptText: `You are extracting data from a TOEIC certificate or score report.

Return ONLY valid JSON. Do not include markdown.
Return this object shape:
{
  "certificate_type": "TOEIC",
  "structured_data": {
    "certificate_type": "TOEIC",
    "candidate_name": string or null,
    "test_date": "YYYY-MM-DD" or null,
    "valid_until": "YYYY-MM-DD" or null,
    "identification_number": string or null,
    "listening_score": number or null,
    "reading_score": number or null,
    "total_score": number or null,
    "listening_abilities": [
      {"ability": string, "percent_correct": number or null}
    ],
    "reading_abilities": [
      {"ability": string, "percent_correct": number or null}
    ],
    "issuing_organization": string or null,
    "qr_code": string or null
  },
  "core_fields": {
    "candidateFullName": {"value": string, "confidence": number},
    "candidateCode": {"value": string, "confidence": number},
    "certificateName": {"value": "TOEIC Certificate", "confidence": number},
    "issuerName": {"value": string, "confidence": number},
    "issueDate": {"value": "YYYY-MM-DD", "confidence": number},
    "expiryDate": {"value": "YYYY-MM-DD", "confidence": number},
    "score": {"value": string, "confidence": number}
  }
}

Rules:
- Extract only information present in OCR text.
- Normalize dates to YYYY-MM-DD when possible.
- candidateCode and identification_number must use the Identification Number beside the candidate profile block, not footer codes like VN20010.
- issueDate must map from Test Date.
- expiryDate must map from Valid Until when visible.
- issuing_organization should prefer the specific issuer or official representative text visible on the certificate, such as "IIG Vietnam" or the official representative line, not just the TOEIC brand header.
- If both ETS and a more specific local representative are visible, prefer the more specific representative for issuing_organization and issuerName.
- listening_score must come from the LISTENING section's "Your score" value.
- reading_score must come from the READING section's "Your score" value.
- listening_score and reading_score must use the actual "Your score" values, not the scale endpoints like 5 or 495.
- score should be the total score when present.
- TOEIC certificates usually do not contain a certificate code. Do not copy candidateCode/identification_number into certificateCode.
- Extract the lower "ABILITIES MEASURED" percent values when visible.
- For listening_abilities, return exactly 4 items in this order: short spoken gist/context, extended spoken gist/context, details in short spoken texts, details in extended spoken texts. Use values like 93, 93, 80, 84 when visible.
- For reading_abilities, return exactly 5 items in this order: inferences, specific information, connect information across texts, vocabulary, grammar. Use values like 73, 57, 68, 75, 76 when visible.
- If an ability percent is unclear, use null. Do not invent percent values.
- Use null for unknown structured_data values. Omit unknown core_fields.

OCR text:
{{OCR_TEXT}}`,
  },
  {
    certificateType: 'GENERIC',
    displayName: 'Generic Certificate',
    promptText: `You are extracting certificate metadata from OCR text.

Return ONLY valid JSON. Do not include markdown.
Use these exact field names:
- candidateFullName
- candidateCode
- certificateName
- certificateCode
- issuerName
- issueDate
- expiryDate
- score

For each field, return an object:
{"value": string, "confidence": number}

Rules:
- Extract only information present in the OCR text.
- Do not guess missing fields.
- Normalize dates to YYYY-MM-DD when possible.
- Preserve names and codes as they appear, but remove OCR line-break noise.
- If a field is unknown, omit it or set it to null.

OCR text:
{{OCR_TEXT}}`,
  },
] as const;

@Injectable()
export class AdminService {
  constructor(
    private prisma: PrismaService,
    private solana: SolanaAnchorService,
  ) {}

  async getSummary() {
    const [
      organizations,
      managers,
      activeManagers,
      disabledManagers,
      staff,
      certificates,
      issuedCertificates,
      pendingPayments,
      paidPayments,
      totalPaid,
      recentManagers,
      recentPayments,
    ] = await Promise.all([
      this.prisma.organization.count({ where: { code: { not: 'CERTCHAIN_PLATFORM' } } }),
      this.prisma.user.count({ where: { role: UserRole.ISSUER_MANAGER } }),
      this.prisma.user.count({ where: { role: UserRole.ISSUER_MANAGER, status: UserStatus.ACTIVE } }),
      this.prisma.user.count({ where: { role: UserRole.ISSUER_MANAGER, status: UserStatus.DISABLED } }),
      this.prisma.user.count({ where: { role: UserRole.ISSUER_STAFF } }),
      this.prisma.certificate.count(),
      this.prisma.certificate.count({ where: { status: 'ISSUED' } }),
      this.prisma.certificateSlotPurchase.count({ where: { status: PaymentStatus.PENDING } }),
      this.prisma.certificateSlotPurchase.count({ where: { status: PaymentStatus.PAID } }),
      this.prisma.certificateSlotPurchase.aggregate({
        where: { status: PaymentStatus.PAID },
        _sum: { amountVnd: true, slots: true },
      }),
      this.prisma.user.findMany({
        where: { role: UserRole.ISSUER_MANAGER },
        orderBy: { createdAt: 'desc' },
        take: 5,
        select: {
          id: true,
          fullName: true,
          email: true,
          status: true,
          createdAt: true,
          organization: { select: { id: true, name: true, code: true } },
        },
      }),
      this.prisma.certificateSlotPurchase.findMany({
        orderBy: { createdAt: 'desc' },
        take: 5,
        include: {
          organization: { select: { id: true, name: true, code: true } },
          createdBy: { select: { id: true, fullName: true, email: true } },
        },
      }),
    ]);

    return {
      stats: {
        organizations,
        managers,
        activeManagers,
        disabledManagers,
        staff,
        certificates,
        issuedCertificates,
        pendingPayments,
        paidPayments,
        revenueVnd: totalPaid._sum.amountVnd ?? 0,
        paidSlots: totalPaid._sum.slots ?? 0,
      },
      recentManagers: recentManagers.map((manager) => this.formatManager(manager)),
      recentPayments: recentPayments.map((purchase) => this.formatPurchase(purchase)),
    };
  }

  async getManagers() {
    const managers = await this.prisma.user.findMany({
      where: { role: UserRole.ISSUER_MANAGER },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        fullName: true,
        email: true,
        status: true,
        lastLoginAt: true,
        createdAt: true,
        organization: {
          select: {
            id: true,
            name: true,
            code: true,
            certificateSlotLimit: true,
            _count: {
              select: {
                users: true,
                certificates: true,
                slotPurchases: true,
              },
            },
          },
        },
      },
    });

    return managers.map((manager) => this.formatManager(manager));
  }

  async updateManagerStatus(userId: string, status: 'ACTIVE' | 'DISABLED' | 'PENDING_INVITE') {
    if (!Object.values(UserStatus).includes(status)) {
      throw new BadRequestException('Invalid manager status.');
    }

    const manager = await this.prisma.user.findFirst({
      where: { id: userId, role: UserRole.ISSUER_MANAGER },
      select: { id: true },
    });

    if (!manager) {
      throw new NotFoundException('Issuer manager not found.');
    }

    const updated = await this.prisma.user.update({
      where: { id: userId },
      data: { status },
      select: {
        id: true,
        fullName: true,
        email: true,
        status: true,
        lastLoginAt: true,
        createdAt: true,
        organization: {
          select: {
            id: true,
            name: true,
            code: true,
            certificateSlotLimit: true,
            _count: {
              select: {
                users: true,
                certificates: true,
                slotPurchases: true,
              },
            },
          },
        },
      },
    });

    return this.formatManager(updated);
  }

  async getPayments() {
    const [purchases, webhooks] = await Promise.all([
      this.prisma.certificateSlotPurchase.findMany({
        orderBy: { createdAt: 'desc' },
        take: 100,
        include: {
          organization: { select: { id: true, name: true, code: true } },
          createdBy: { select: { id: true, fullName: true, email: true } },
        },
      }),
      this.prisma.sePayWebhookTransaction.findMany({
        orderBy: { createdAt: 'desc' },
        take: 100,
        include: {
          organization: { select: { id: true, name: true, code: true } },
        },
      }),
    ]);

    return {
      purchases: purchases.map((purchase) => this.formatPurchase(purchase)),
      webhooks: webhooks.map((webhook) => ({
        id: webhook.id,
        organization: webhook.organization
          ? {
              id: webhook.organization.id,
              name: webhook.organization.name,
              code: webhook.organization.code,
            }
          : null,
        slotPurchaseId: webhook.slotPurchaseId,
        sepayTransactionId: webhook.sepayTransactionId,
        gateway: webhook.gateway,
        accountNumber: webhook.accountNumber,
        transferType: webhook.transferType,
        transferAmount: webhook.transferAmount,
        content: webhook.content,
        referenceCode: webhook.referenceCode,
        transactionDate: webhook.transactionDate,
        createdAt: webhook.createdAt,
      })),
    };
  }

  async getBlockchainStatus() {
    return this.solana.getAdminWalletStatus();
  }

  async getPromptTemplates() {
    await this.ensureDefaultPromptTemplates();

    const templates = await this.prisma.certificatePromptTemplate.findMany({
      orderBy: { certificateType: 'asc' },
      include: {
        updatedBy: { select: { id: true, fullName: true, email: true } },
      },
    });

    return templates.map((template) => ({
      id: template.id,
      certificateType: template.certificateType,
      displayName: template.displayName,
      promptText: template.promptText,
      defaultPromptText: this.getDefaultPromptText(template.certificateType),
      isActive: template.isActive,
      updatedBy: template.updatedBy
        ? {
            id: template.updatedBy.id,
            fullName: template.updatedBy.fullName,
            email: template.updatedBy.email,
          }
        : null,
      createdAt: template.createdAt,
      updatedAt: template.updatedAt,
    }));
  }

  async createPromptTemplate(
    body: { certificateType: string; displayName: string; promptText: string; isActive?: boolean },
    userId: string,
  ) {
    await this.ensureDefaultPromptTemplates();

    const certificateType = this.normalizeCertificateType(body.certificateType);
    const displayName = body.displayName?.trim();
    const promptText = body.promptText?.trim();

    if (!displayName || displayName.length < 3) {
      throw new BadRequestException('Display name is required.');
    }

    if (!promptText || promptText.length < 50) {
      throw new BadRequestException('Prompt text is too short.');
    }

    const existing = await this.prisma.certificatePromptTemplate.findUnique({
      where: { certificateType },
      select: { id: true },
    });

    if (existing) {
      throw new BadRequestException('Certificate type already exists.');
    }

    const created = await this.prisma.certificatePromptTemplate.create({
      data: {
        certificateType,
        displayName,
        promptText,
        isActive: body.isActive ?? true,
        updatedById: userId,
      },
      include: {
        updatedBy: { select: { id: true, fullName: true, email: true } },
      },
    });

    return {
      id: created.id,
      certificateType: created.certificateType,
      displayName: created.displayName,
      promptText: created.promptText,
      defaultPromptText: this.getDefaultPromptText(created.certificateType),
      isActive: created.isActive,
      updatedBy: created.updatedBy
        ? {
            id: created.updatedBy.id,
            fullName: created.updatedBy.fullName,
            email: created.updatedBy.email,
          }
        : null,
      createdAt: created.createdAt,
      updatedAt: created.updatedAt,
    };
  }

  async updatePromptTemplate(
    certificateType: string,
    body: { promptText?: string; isActive?: boolean },
    userId: string,
  ) {
    await this.ensureDefaultPromptTemplates();

    const normalizedType = this.normalizeCertificateType(certificateType);
    const existing = await this.prisma.certificatePromptTemplate.findUnique({
      where: { certificateType: normalizedType },
    });

    if (!existing) {
      throw new NotFoundException('Prompt template not found.');
    }

    const promptText = body.promptText;
    if (promptText !== undefined && promptText.trim().length < 50) {
      throw new BadRequestException('Prompt text is too short.');
    }

    const updated = await this.prisma.certificatePromptTemplate.update({
      where: { certificateType: normalizedType },
      data: {
        ...(promptText !== undefined ? { promptText: promptText.trim() } : {}),
        ...(body.isActive !== undefined ? { isActive: Boolean(body.isActive) } : {}),
        updatedById: userId,
      },
      include: {
        updatedBy: { select: { id: true, fullName: true, email: true } },
      },
    });

    return {
      id: updated.id,
      certificateType: updated.certificateType,
      displayName: updated.displayName,
      promptText: updated.promptText,
      defaultPromptText: this.getDefaultPromptText(updated.certificateType),
      isActive: updated.isActive,
      updatedBy: updated.updatedBy
        ? {
            id: updated.updatedBy.id,
            fullName: updated.updatedBy.fullName,
            email: updated.updatedBy.email,
          }
        : null,
      createdAt: updated.createdAt,
      updatedAt: updated.updatedAt,
    };
  }

  private formatManager(manager: any) {
    return {
      id: manager.id,
      fullName: manager.fullName,
      email: manager.email,
      status: manager.status,
      lastLoginAt: manager.lastLoginAt,
      createdAt: manager.createdAt,
      organization: manager.organization
        ? {
            id: manager.organization.id,
            name: manager.organization.name,
            code: manager.organization.code,
            certificateSlotLimit: manager.organization.certificateSlotLimit,
            usersCount: manager.organization._count?.users ?? undefined,
            certificatesCount: manager.organization._count?.certificates ?? undefined,
            slotPurchasesCount: manager.organization._count?.slotPurchases ?? undefined,
          }
        : null,
    };
  }

  private formatPurchase(purchase: any) {
    return {
      id: purchase.id,
      organization: purchase.organization
        ? {
            id: purchase.organization.id,
            name: purchase.organization.name,
            code: purchase.organization.code,
          }
        : null,
      createdBy: purchase.createdBy
        ? {
            id: purchase.createdBy.id,
            fullName: purchase.createdBy.fullName,
            email: purchase.createdBy.email,
          }
        : null,
      slots: purchase.slots,
      amountVnd: purchase.amountVnd,
      paymentCode: purchase.paymentCode,
      status: purchase.status,
      paidAt: purchase.paidAt,
      expiresAt: purchase.expiresAt,
      sepayTransactionId: purchase.sepayTransactionId,
      createdAt: purchase.createdAt,
    };
  }

  private async ensureDefaultPromptTemplates() {
    for (const template of defaultPromptTemplates) {
      const existing = await this.prisma.certificatePromptTemplate.findUnique({
        where: { certificateType: template.certificateType },
        select: { id: true },
      });

      if (!existing) {
        await this.prisma.certificatePromptTemplate.create({
          data: template,
        });
      }
    }
  }

  private normalizeCertificateType(value: string) {
    const normalized = value
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '');

    if (!normalized) {
      throw new BadRequestException('Certificate type is required.');
    }

    if (normalized.length > 40) {
      throw new BadRequestException('Certificate type is too long.');
    }

    return normalized;
  }

  private getDefaultPromptText(certificateType: string) {
    return defaultPromptTemplates.find((template) => template.certificateType === certificateType)?.promptText ?? '';
  }
}
