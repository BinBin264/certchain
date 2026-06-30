import * as crypto from 'crypto';
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from 'src/infrastructures/prisma/prisma.service';
import { CreateSlotPurchaseDto } from './dto/create-slot-purchase.dto';
import { SePayWebhookDto } from './dto/sepay-webhook.dto';

const PAYMENT_CODE_PREFIX = 'CCS';
const SEPAY_SIGNATURE_FIELD_ORDER = [
  'order_amount',
  'merchant',
  'currency',
  'operation',
  'order_description',
  'order_invoice_number',
  'customer_id',
  'payment_method',
  'success_url',
  'error_url',
  'cancel_url',
] as const;
const SLOT_PACKAGES = [
  { code: 'STARTER', name: 'Starter', amountUsd: 100, slots: 200 },
  { code: 'PRO', name: 'Pro', amountUsd: 200, slots: 500 },
  { code: 'SCALE', name: 'Scale', amountUsd: 500, slots: 1000 },
] as const;

type SlotPackageCode = (typeof SLOT_PACKAGES)[number]['code'];
type CheckoutFieldName = (typeof SEPAY_SIGNATURE_FIELD_ORDER)[number] | 'signature';

@Injectable()
export class BillingService {
  private readonly logger = new Logger(BillingService.name);

  constructor(
    private prisma: PrismaService,
    private config: ConfigService,
  ) {}

  async getSummary(organizationId: string) {
    const [organization, usedSlots, pendingPurchases, recentPurchases] = await Promise.all([
      this.prisma.organization.findUnique({
        where: { id: organizationId },
        select: { certificateSlotLimit: true },
      }),
      this.getUsedSlots(organizationId),
      this.prisma.certificateSlotPurchase.count({
        where: { organizationId, status: 'PENDING' },
      }),
      this.prisma.certificateSlotPurchase.findMany({
        where: { organizationId },
        orderBy: { createdAt: 'desc' },
        take: 8,
      }),
    ]);

    const totalSlots = organization?.certificateSlotLimit ?? 0;
    return {
      totalSlots,
      usedSlots,
      remainingSlots: Math.max(0, totalSlots - usedSlots),
      pendingPurchases,
      usdToVndRate: this.getUsdToVndRate(),
      packages: SLOT_PACKAGES.map((item) => this.formatPackage(item)),
      recentPurchases: recentPurchases.map((purchase) => this.formatPurchase(purchase)),
    };
  }

  async createSlotPurchase(
    dto: CreateSlotPurchaseDto,
    organizationId: string,
    userId: string,
  ) {
    const selectedPackage = this.getPackage(dto.packageCode);
    const slots = selectedPackage.slots;
    const amountVnd = this.usdToVnd(selectedPackage.amountUsd);
    const paymentCode = await this.generatePaymentCode();
    const qrImageUrl = this.buildQrImageUrl(amountVnd, paymentCode);
    const expiresAt = new Date(Date.now() + 30 * 60 * 1000);

    const purchase = await this.prisma.certificateSlotPurchase.create({
      data: {
        organizationId,
        createdById: userId,
        slots,
        amountVnd,
        paymentCode,
        qrImageUrl,
        expiresAt,
      },
    });

    return this.formatPurchase(purchase);
  }

  async confirmSandboxSlotPurchase(paymentCode: string, organizationId: string) {
    if (!this.isSePaySandboxMode()) {
      throw new ForbiddenException('Sandbox payment confirmation is disabled outside SePay test mode.');
    }

    const normalizedCode = paymentCode.trim().toUpperCase();
    const purchase = await this.prisma.certificateSlotPurchase.findFirst({
      where: {
        paymentCode: normalizedCode,
        organizationId,
      },
    });

    if (!purchase) {
      throw new BadRequestException('Slot purchase not found.');
    }

    if (purchase.status === 'PAID') {
      return this.formatPurchase(purchase);
    }

    if (purchase.status !== 'PENDING') {
      throw new BadRequestException('Slot purchase is not pending.');
    }

    const transactionId = `sandbox-${normalizedCode}`;

    const [updatedPurchase] = await this.prisma.$transaction([
      this.prisma.certificateSlotPurchase.update({
        where: { id: purchase.id },
        data: {
          status: 'PAID',
          paidAt: new Date(),
          sepayTransactionId: transactionId,
          webhookPayload: {
            source: 'sandbox-success-callback',
            paymentCode: normalizedCode,
          },
        },
      }),
      this.prisma.organization.update({
        where: { id: purchase.organizationId },
        data: { certificateSlotLimit: { increment: purchase.slots } },
      }),
    ]);

    return this.formatPurchase(updatedPurchase);
  }

  async assertCanIssueCertificate(organizationId: string) {
    const summary = await this.getSummary(organizationId);

    if (summary.remainingSlots <= 0) {
      throw new BadRequestException(
        'No certificate blockchain slots remaining. Manager must buy more slots before finalizing.',
      );
    }

    return summary;
  }

  async handleSePayWebhook(
    dto: SePayWebhookDto,
    authorizationHeader?: string,
    secretKeyHeader?: string,
  ) {
    this.assertWebhookAuthorization(authorizationHeader, secretKeyHeader);

    const normalized = this.normalizeSePayPayload(dto);
    const transferType = normalized.transferType;
    const transferAmount = normalized.transferAmount;
    const sepayTransactionId = normalized.sepayTransactionId;
    const paymentCode = normalized.paymentCode;

    if (!sepayTransactionId) {
      throw new BadRequestException('Missing SePay transaction id.');
    }

    if (transferType !== 'in') {
      await this.recordWebhookOnly(dto, sepayTransactionId, transferAmount, transferType);
      return { success: true, ignored: true };
    }

    if (!paymentCode) {
      await this.recordWebhookOnly(dto, sepayTransactionId, transferAmount, transferType);
      return { success: true, ignored: true };
    }

    const purchase = await this.prisma.certificateSlotPurchase.findUnique({
      where: { paymentCode },
    });

    if (!purchase || purchase.status !== 'PENDING') {
      await this.recordWebhookOnly(dto, sepayTransactionId, transferAmount, transferType);
      return { success: true, ignored: true };
    }

    if (transferAmount < purchase.amountVnd) {
      await this.recordWebhookOnly(dto, sepayTransactionId, transferAmount, transferType);
      return { success: true, ignored: true };
    }

    try {
      await this.prisma.$transaction([
        this.prisma.sePayWebhookTransaction.create({
          data: {
            organizationId: purchase.organizationId,
            slotPurchaseId: purchase.id,
            sepayTransactionId,
            gateway: normalized.gateway,
            accountNumber: normalized.accountNumber,
            transferType,
            transferAmount,
            content: normalized.content,
            referenceCode: normalized.referenceCode,
            transactionDate: this.parseSePayDate(normalized.transactionDate),
            rawPayload: this.toJsonPayload(dto),
          },
        }),
        this.prisma.certificateSlotPurchase.update({
          where: { id: purchase.id },
          data: {
            status: 'PAID',
            paidAt: new Date(),
            sepayTransactionId,
            webhookPayload: this.toJsonPayload(dto),
          },
        }),
        this.prisma.organization.update({
          where: { id: purchase.organizationId },
          data: { certificateSlotLimit: { increment: purchase.slots } },
        }),
      ]);
    } catch (error) {
      if (this.isUniqueConstraintError(error)) {
        return { success: true, duplicated: true };
      }
      throw error;
    }

    return { success: true, creditedSlots: purchase.slots, paymentCode };
  }

  private async getUsedSlots(organizationId: string) {
    return this.prisma.certificateBlockchainRecord.count({
      where: {
        txStatus: 'CONFIRMED',
        certificate: { organizationId },
      },
    });
  }

  private getUsdToVndRate() {
    return Number(this.config.get<string>('USD_TO_VND_RATE') ?? '25000');
  }

  private usdToVnd(amountUsd: number) {
    return Math.round(amountUsd * this.getUsdToVndRate());
  }

  private getPackage(packageCode: SlotPackageCode) {
    const selectedPackage = SLOT_PACKAGES.find((item) => item.code === packageCode);
    if (!selectedPackage) {
      throw new BadRequestException('Invalid certificate slot package.');
    }
    return selectedPackage;
  }

  private formatPackage(slotPackage: (typeof SLOT_PACKAGES)[number]) {
    return {
      code: slotPackage.code,
      name: slotPackage.name,
      amountUsd: slotPackage.amountUsd,
      amountVnd: this.usdToVnd(slotPackage.amountUsd),
      slots: slotPackage.slots,
    };
  }

  private buildGatewayCheckout(purchase: {
    amountVnd: number;
    paymentCode: string;
    slots: number;
    status: string;
  }) {
    const merchantId = this.config.get<string>('SEPAY_MERCHANT_ID')?.trim();
    const secretKey = this.config.get<string>('SEPAY_SECRET_KEY')?.trim();

    if (!merchantId || !secretKey || purchase.status !== 'PENDING') {
      return null;
    }

    const frontendBaseUrl = this.getPublicFrontendBaseUrl();
    if (!frontendBaseUrl) {
      return null;
    }

    const orderDescription = `${purchase.paymentCode} CertChain ${purchase.slots} slots`;
    const checkoutFields = this.createCheckoutFields({
      order_amount: String(purchase.amountVnd),
      merchant: merchantId,
      currency: 'VND',
      operation: 'PURCHASE',
      order_description: orderDescription,
      order_invoice_number: purchase.paymentCode,
      payment_method: 'BANK_TRANSFER',
      success_url: this.buildCheckoutCallbackUrl(frontendBaseUrl, 'success', purchase.paymentCode),
      error_url: this.buildCheckoutCallbackUrl(frontendBaseUrl, 'error', purchase.paymentCode),
      cancel_url: this.buildCheckoutCallbackUrl(frontendBaseUrl, 'cancel', purchase.paymentCode),
    });
    const actionUrl = this.buildSePayCheckoutUrl(merchantId, secretKey);

    this.logger.log(
      `SePay checkout payload ${JSON.stringify({
        actionUrl,
        paymentCode: purchase.paymentCode,
        merchant: merchantId,
        amountVnd: purchase.amountVnd,
        frontendBaseUrl,
        fields: checkoutFields,
      })}`,
    );

    return {
      actionUrl,
      paymentMethod: 'BANK_TRANSFER',
      provider: 'SEPAY_GATEWAY',
      fields: checkoutFields,
    };
  }

  private buildSePayCheckoutUrl(merchantId: string, secretKey: string) {
    const configuredEnv = this.config
      .get<string>('SEPAY_GATEWAY_ENV')
      ?.trim()
      .toLowerCase();
    const env =
      configuredEnv === 'sandbox' || configuredEnv === 'production'
        ? configuredEnv
        : this.inferSePayEnvironment(merchantId, secretKey);
    const version = this.config.get<string>('SEPAY_CHECKOUT_VERSION')?.trim() || 'v1';
    const host = env === 'sandbox' ? 'pay-sandbox.sepay.vn' : 'pay.sepay.vn';

    return `https://${host}/${version}/checkout/init`;
  }

  private inferSePayEnvironment(merchantId: string, secretKey: string) {
    const merchant = merchantId.toUpperCase();
    const secret = secretKey.toLowerCase();

    if (merchant.startsWith('SP-TEST-') || secret.startsWith('spsk_test_')) {
      return 'sandbox';
    }

    return 'production';
  }

  private isSePaySandboxMode() {
    const configuredEnv = this.config
      .get<string>('SEPAY_GATEWAY_ENV')
      ?.trim()
      .toLowerCase();

    if (configuredEnv === 'sandbox') {
      return true;
    }

    const merchantId = this.config.get<string>('SEPAY_MERCHANT_ID')?.trim() ?? '';
    const secretKey = this.config.get<string>('SEPAY_SECRET_KEY')?.trim() ?? '';
    return this.inferSePayEnvironment(merchantId, secretKey) === 'sandbox';
  }

  private buildQrImageUrl(amountVnd: number, paymentCode: string) {
    if (this.config.get<string>('SEPAY_MERCHANT_ID') && this.config.get<string>('SEPAY_SECRET_KEY')) {
      return null;
    }

    const account = this.config.get<string>('SEPAY_BANK_ACCOUNT');
    const bank = this.config.get<string>('SEPAY_BANK_NAME');

    if (!account || !bank) {
      return null;
    }

    const params = new URLSearchParams({
      acc: account,
      bank,
      amount: String(amountVnd),
      des: paymentCode,
    });

    return `https://qr.sepay.vn/img?${params.toString()}`;
  }

  private createCheckoutFields(fields: Partial<Record<CheckoutFieldName, string>>) {
    const secretKey = this.config.get<string>('SEPAY_SECRET_KEY')?.trim();
    if (!secretKey) {
      return [];
    }

    const orderedFields = SEPAY_SIGNATURE_FIELD_ORDER
      .map((name) => {
        const value = fields[name];
        return value ? { name, value } : null;
      })
      .filter((item): item is { name: (typeof SEPAY_SIGNATURE_FIELD_ORDER)[number]; value: string } => Boolean(item));

    const signature = this.signCheckoutFields(orderedFields, secretKey);

    return [
      ...orderedFields,
      { name: 'signature' as const, value: signature },
    ];
  }

  private signCheckoutFields(
    fields: ReadonlyArray<{ name: (typeof SEPAY_SIGNATURE_FIELD_ORDER)[number]; value: string }>,
    secretKey: string,
  ) {
    const signedString = fields.map((field) => `${field.name}=${field.value}`).join(',');
    return crypto
      .createHmac('sha256', secretKey)
      .update(signedString)
      .digest('base64');
  }

  private getPublicFrontendBaseUrl() {
    const rawCandidates = [
      this.config.get<string>('APP_BASE_URL'),
      this.config.get<string>('CLOUDFLARE_FE_URL'),
    ].filter((value): value is string => Boolean(value));

    const normalizedCandidates = rawCandidates
      .map((value) => value.trim().replace(/\/+$/, ''))
      .filter(Boolean);

    const publicCandidate = normalizedCandidates.find((value) => this.isPublicHttpUrl(value));
    return publicCandidate ?? normalizedCandidates[0] ?? null;
  }

  private isPublicHttpUrl(value: string) {
    try {
      const url = new URL(value);
      if (!/^https?:$/.test(url.protocol)) {
        return false;
      }

      const hostname = url.hostname.toLowerCase();
      return !['localhost', '127.0.0.1', '::1'].includes(hostname) && !hostname.endsWith('.local');
    } catch {
      return false;
    }
  }

  private buildCheckoutCallbackUrl(
    baseUrl: string,
    state: 'success' | 'error' | 'cancel',
    paymentCode: string,
  ) {
    const url = new URL('/dashboard/billing', `${baseUrl}/`);
    url.searchParams.set('payment', state);
    url.searchParams.set('code', paymentCode);
    return url.toString();
  }

  private assertWebhookAuthorization(authorizationHeader?: string, secretKeyHeader?: string) {
    const configuredApiKey = this.config.get<string>('SEPAY_WEBHOOK_API_KEY');
    const configuredSecretKey =
      this.config.get<string>('SEPAY_IPN_SECRET') ??
      this.config.get<string>('SEPAY_IPN_SECRET_KEY') ??
      configuredApiKey;

    if (!configuredApiKey && !configuredSecretKey) {
      return;
    }

    const validApiKey = configuredApiKey && authorizationHeader === `Apikey ${configuredApiKey}`;
    const validSecretKey = configuredSecretKey && secretKeyHeader === configuredSecretKey;

    if (!validApiKey && !validSecretKey) {
      throw new UnauthorizedException('Invalid SePay webhook secret.');
    }
  }

  private async recordWebhookOnly(
    dto: SePayWebhookDto,
    sepayTransactionId: string,
    transferAmount: number,
    transferType: string,
  ) {
    try {
      await this.prisma.sePayWebhookTransaction.create({
        data: {
          sepayTransactionId,
          gateway: dto.gateway ?? null,
          accountNumber: dto.accountNumber ?? null,
          transferType: transferType || 'unknown',
          transferAmount,
          content: dto.content ?? null,
          referenceCode: dto.referenceCode ?? null,
          transactionDate: this.parseSePayDate(dto.transactionDate),
          rawPayload: this.toJsonPayload(dto),
        },
      });
    } catch (error) {
      if (!this.isUniqueConstraintError(error)) {
        throw error;
      }
    }
  }

  private extractPaymentCode(dto: SePayWebhookDto) {
    const candidates = [
      dto.code,
      dto.content,
      dto.order?.order_invoice_number,
      dto.order?.order_description,
    ]
      .filter(Boolean)
      .join(' ');
    const match = candidates.match(new RegExp(`${PAYMENT_CODE_PREFIX}[A-Z0-9]{8,18}`, 'i'));
    return match?.[0]?.toUpperCase() ?? null;
  }

  private normalizeSePayPayload(dto: SePayWebhookDto) {
    const isPaymentGatewayIpn = Boolean(dto.notification_type || dto.order || dto.transaction);

    if (!isPaymentGatewayIpn) {
      return {
        transferType: String(dto.transferType ?? '').toLowerCase(),
        transferAmount: Number(dto.transferAmount ?? 0),
        sepayTransactionId: String(dto.id ?? dto.referenceCode ?? '').trim(),
        paymentCode: this.extractPaymentCode(dto),
        gateway: dto.gateway ?? null,
        accountNumber: dto.accountNumber ?? null,
        content: dto.content ?? null,
        referenceCode: dto.referenceCode ?? null,
        transactionDate: dto.transactionDate,
      };
    }

    const notificationType = String(dto.notification_type ?? '').toUpperCase();
    const transactionStatus = String(dto.transaction?.transaction_status ?? '').toUpperCase();
    const orderStatus = String(dto.order?.order_status ?? '').toUpperCase();
    const isPaid =
      notificationType === 'ORDER_PAID' ||
      transactionStatus === 'APPROVED' ||
      orderStatus === 'CAPTURED';

    const transactionAmount =
      dto.transaction?.transaction_amount ?? dto.order?.order_amount ?? dto.transferAmount ?? 0;

    return {
      transferType: isPaid ? 'in' : 'out',
      transferAmount: Number(transactionAmount),
      sepayTransactionId: String(
        dto.transaction?.transaction_id ??
          dto.transaction?.id ??
          dto.order?.id ??
          dto.id ??
          dto.referenceCode ??
          '',
      ).trim(),
      paymentCode: this.extractPaymentCode(dto),
      gateway: dto.transaction?.transaction_type ?? 'sepay-payment-gateway',
      accountNumber: dto.accountNumber ?? null,
      content: dto.order?.order_description ?? dto.content ?? null,
      referenceCode: dto.order?.order_id ?? dto.referenceCode ?? null,
      transactionDate: dto.transaction?.transaction_date ?? dto.transactionDate,
    };
  }

  private toJsonPayload(value: unknown): any {
    return JSON.parse(JSON.stringify(value));
  }

  private async generatePaymentCode() {
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const code = `${PAYMENT_CODE_PREFIX}${crypto.randomBytes(5).toString('hex').toUpperCase()}`;
      const existing = await this.prisma.certificateSlotPurchase.findUnique({
        where: { paymentCode: code },
        select: { id: true },
      });
      if (!existing) return code;
    }

    throw new ForbiddenException('Unable to generate unique SePay payment code.');
  }

  private parseSePayDate(value?: string) {
    if (!value) return null;
    const isoLike = value.includes('T') ? value : value.replace(' ', 'T');
    const date = new Date(isoLike);
    return Number.isNaN(date.valueOf()) ? null : date;
  }

  private isUniqueConstraintError(error: unknown) {
    return Boolean(
      error &&
        typeof error === 'object' &&
        'code' in error &&
        (error as { code?: string }).code === 'P2002',
    );
  }

  private formatPurchase(purchase: {
    id: string;
    slots: number;
    amountVnd: number;
    paymentCode: string;
    status: string;
    qrImageUrl: string | null;
    paidAt: Date | null;
    expiresAt: Date | null;
    createdAt: Date;
  }) {
    const gatewayCheckout = this.buildGatewayCheckout(purchase);

    return {
      id: purchase.id,
      slots: purchase.slots,
      packageCode: this.packageCodeFromSlots(purchase.slots),
      amountVnd: purchase.amountVnd,
      paymentCode: purchase.paymentCode,
      status: purchase.status,
      qrImageUrl: purchase.qrImageUrl,
      gatewayCheckout,
      paidAt: purchase.paidAt,
      expiresAt: purchase.expiresAt,
      createdAt: purchase.createdAt,
    };
  }

  private packageCodeFromSlots(slots: number) {
    return SLOT_PACKAGES.find((item) => item.slots === slots)?.code ?? null;
  }
}
