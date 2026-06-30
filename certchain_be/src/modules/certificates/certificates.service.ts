import * as crypto from 'crypto';
import * as nodemailer from 'nodemailer';
import * as QRCode from 'qrcode';
import * as XLSX from 'xlsx';
import { mkdir, readFile, rm, writeFile } from 'fs/promises';
import { basename, dirname, join, resolve } from 'path';
import sharp = require('sharp');
import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { BillingService } from 'src/modules/billing/billing.service';
import { AiOcrService } from 'src/infrastructures/ai/ai-ocr.service';
import { AiOcrStructuredField, AiOcrVerifyDataResponse } from 'src/infrastructures/ai/ai-ocr.types';
import { SolanaAnchorService } from 'src/infrastructures/solana/solana-anchor.service';
import { PrismaService } from 'src/infrastructures/prisma/prisma.service';
import { CreateCertificateDto } from './dto/create-certificate.dto';
import { ListCertificateDto } from './dto/list-certificate.dto';
import { OcrReviewDto } from './dto/ocr-review.dto';
import { RejectCertificateDto } from './dto/reject-certificate.dto';
import { RevokeCertificateDto } from './dto/revoke-certificate.dto';

type CertificateFieldSuggestion = {
  value: string;
  confidence: number;
  source: string;
} | null;

type CertificateSuggestedFields = Record<string, CertificateFieldSuggestion>;
type JsonRecord = Record<string, unknown>;

const TOEIC_LISTENING_ABILITIES = [
  'Can infer gist, purpose and basic context based on information that is explicitly stated in short spoken texts',
  'Can infer gist, purpose and basic context based on information that is explicitly stated in extended spoken texts',
  'Can understand details in short spoken texts',
  'Can understand details in extended spoken texts',
];

const TOEIC_READING_ABILITIES = [
  'Can make inferences based on information in written texts',
  'Can locate and understand specific information in written texts',
  'Can connect information across multiple sentences in a single written text and across texts',
  'Can understand vocabulary in written texts',
  'Can understand grammar in written texts',
];

type BulkImportFile = {
  originalname: string;
  mimetype: string;
  size: number;
  buffer?: Buffer;
};

type BulkImportFileWithPath = BulkImportFile & {
  relativePath: string;
};

type BulkStudentRow = {
  rowNumber: number;
  candidateFullName: string;
  email?: string;
  phone?: string;
  candidateCode?: string;
  fileName?: string;
  certificateName?: string;
  certificateCode?: string;
  issueDate?: string;
  expiryDate?: string;
  score?: string;
};

type OcrReviewSeed = Partial<
  Pick<
    OcrReviewDto,
    | 'candidateFullName'
    | 'candidateCode'
    | 'certificateName'
    | 'certificateCode'
    | 'issuerName'
    | 'issueDate'
    | 'expiryDate'
    | 'score'
  >
>;

type IssuedCertificateDeliveryResult = {
  emailSent: boolean;
  studentEmail?: string;
  issuedFileUrl?: string;
  reason?: string;
};

const fallbackCertificateTypes = [
  {
    certificateType: 'TOEIC',
    displayName: 'TOEIC Certificate',
    description: 'TOEIC score report with listening, reading and total score.',
  },
  {
    certificateType: 'HSK',
    displayName: 'HSK Certificate',
    description: 'Chinese proficiency certificate with level, candidate number and scores.',
  },
];

@Injectable()
export class CertificatesService {
  private mailTransporter: nodemailer.Transporter | null | undefined;

  constructor(
    private prisma: PrismaService,
    private solana: SolanaAnchorService,
    private config: ConfigService,
    private aiOcr: AiOcrService,
    private billing: BillingService,
  ) {}

  // ─── LIST ────────────────────────────────────────────────────────────────────

  async findAll(organizationId: string, query: ListCertificateDto) {
    const { search, status, blockchainStatus } = query;

    const certificates = await this.prisma.certificate.findMany({
      where: {
        organizationId,
        ...(status && { status }),
        ...(search && {
          OR: [
            { candidateFullName: { contains: search, mode: 'insensitive' } },
            { certificateName: { contains: search, mode: 'insensitive' } },
            { certificateId: { contains: search, mode: 'insensitive' } },
          ],
        }),
        ...(blockchainStatus && {
          blockchainRecord: { txStatus: blockchainStatus },
        }),
      },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        certificateId: true,
        candidateFullName: true,
        certificateName: true,
        issuerName: true,
        status: true,
        issueDate: true,
        blockchainRecord: { select: { txStatus: true } },
      },
    });

    return certificates.map((c) => ({
      id: c.certificateId,
      dbId: c.id,
      candidateName: c.candidateFullName,
      certificateName: c.certificateName,
      issuer: c.issuerName,
      status: c.status,
      blockchainStatus: c.blockchainRecord?.txStatus ?? 'NOT_SUBMITTED',
      issueDate: c.issueDate,
    }));
  }

  // ─── DETAIL ──────────────────────────────────────────────────────────────────

  async findOne(id: string, organizationId: string) {
    const cert = await this.prisma.certificate.findFirst({
      where: this.certIdentifierWhere(id, organizationId),
      include: {
        files: { include: { uploadedBy: { select: { fullName: true } } } },
        ocrResult: { include: { reviewedBy: { select: { fullName: true } } } },
        blockchainRecord: true,
        createdBy: { select: { fullName: true } },
        approvedBy: { select: { fullName: true } },
        rejectedBy: { select: { fullName: true } },
        revokedBy: { select: { fullName: true } },
      },
    });

    if (!cert) throw new NotFoundException('Certificate not found');

    const file = cert.files[0] ?? null;

    return {
      id: cert.certificateId,
      dbId: cert.id,
      status: cert.status,
      certificateName: cert.certificateName,
      certificateCode: cert.certificateCode,
      candidateFullName: cert.candidateFullName,
      candidateId: cert.candidateCode,
      issuerOrganization: cert.issuerName,
      issueDate: cert.issueDate,
      expiryDate: cert.expiryDate,
      scoreOrGrade: cert.score,
      notes: cert.notes,
      file: file
        ? {
            kind: file.fileType.includes('pdf') ? 'pdf' : 'image',
            filename: file.fileName,
            url: file.fileUrl,
            fileType: file.fileType,
            sizeBytes: file.fileSize,
            uploadedAt: file.uploadedAt,
            uploadedBy: file.uploadedBy.fullName,
          }
        : null,
      ocr: cert.ocrResult
        ? {
            status: cert.ocrResult.ocrStatus,
            confidence: cert.ocrResult.confidenceScore,
            rawText: cert.ocrResult.rawText,
            extractedData: cert.ocrResult.extractedJson,
            reviewedData: cert.ocrResult.reviewedDataJson,
            reviewedBy: cert.ocrResult.reviewedBy?.fullName ?? null,
            reviewedAt: cert.ocrResult.reviewedAt,
          }
        : null,
      blockchain: cert.blockchainRecord
        ? {
            network: cert.blockchainRecord.network,
            issuerWallet: cert.blockchainRecord.issuerWalletAddress,
            txStatus: cert.blockchainRecord.txStatus,
            txSignature: cert.blockchainRecord.txSignature,
            canonicalData: cert.blockchainRecord.canonicalData,
            hashSha256: cert.blockchainRecord.hashSha256,
            issuerSignature: cert.blockchainRecord.issuerSignature,
            signaturePayload: cert.blockchainRecord.signaturePayload,
            signatureAlgorithm: cert.blockchainRecord.signatureAlgorithm,
            publicVerifyToken: this.buildActivePublicVerifyToken(
              cert.certificateId,
              cert.blockchainRecord,
            ),
            publicVerifyTokenStatus: cert.blockchainRecord.publicVerifyTokenStatus,
            submittedAt: cert.blockchainRecord.submittedAt,
            confirmedAt: cert.blockchainRecord.confirmedAt,
          }
        : null,
      metadata: {
        createdBy: cert.createdBy.fullName,
        createdAt: cert.createdAt,
        lastUpdated: cert.updatedAt,
        approvedBy: cert.approvedBy?.fullName ?? null,
        approvedAt: cert.approvedAt,
        rejectedBy: cert.rejectedBy?.fullName ?? null,
        rejectionReason: cert.rejectionReason,
        revokedBy: cert.revokedBy?.fullName ?? null,
        revokedAt: cert.revokedAt,
        revocationReason: cert.revocationReason,
      },
    };
  }

  // ─── CREATE ───────────────────────────────────────────────────────────────────

  async findPublicMetadata(certificateId: string) {
    const cert = await this.prisma.certificate.findUnique({
      where: { certificateId },
      include: {
        organization: { select: { name: true, code: true } },
        blockchainRecord: true,
      },
    });

    if (!cert || !cert.blockchainRecord) {
      throw new NotFoundException('Certificate metadata not found');
    }

    return {
      version: 1,
      type: 'CERTCHAIN_CERTIFICATE_METADATA',
      certificateId: cert.certificateId,
      status: cert.status,
      candidate: {
        fullName: cert.candidateFullName,
        reference: cert.candidateCode,
      },
      certificate: {
        name: cert.certificateName,
        code: cert.certificateCode,
        issuerName: cert.issuerName,
        issueDate: cert.issueDate,
        expiryDate: cert.expiryDate,
        score: cert.score,
      },
      organization: {
        name: cert.organization.name,
        code: cert.organization.code,
      },
      blockchain: {
        network: cert.blockchainRecord.network,
        txStatus: cert.blockchainRecord.txStatus,
        txSignature: cert.blockchainRecord.txSignature,
        hashSha256: cert.blockchainRecord.hashSha256,
        issuerWalletAddress: cert.blockchainRecord.issuerWalletAddress,
        issuerSignature: cert.blockchainRecord.issuerSignature,
        signatureAlgorithm: cert.blockchainRecord.signatureAlgorithm,
        submittedAt: cert.blockchainRecord.submittedAt,
        confirmedAt: cert.blockchainRecord.confirmedAt,
      },
      verification: {
        publicVerifyUrl: this.buildPublicVerifyUrl(),
        metadataUri: this.buildMetadataUri(cert.certificateId),
      },
      revoked: {
        isRevoked: cert.status === 'REVOKED',
        revokedAt: cert.revokedAt,
        reason: cert.revocationReason,
      },
      updatedAt: cert.updatedAt,
    };
  }

  async create(dto: CreateCertificateDto, organizationId: string, userId: string) {
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const certificateId = await this.generateCertificateId();

      try {
        return await this.prisma.certificate.create({
          data: {
            organizationId,
            createdById: userId,
            certificateId,
            candidateFullName: dto.candidateFullName,
            candidateCode: dto.candidateCode,
            certificateName: dto.certificateName,
            certificateCode: dto.certificateCode,
            issuerName: dto.issuerName,
            issueDate: new Date(dto.issueDate),
            expiryDate: dto.expiryDate ? new Date(dto.expiryDate) : null,
            score: dto.score,
            notes: dto.notes,
          },
        });
      } catch (error) {
        if (this.isCertificateIdUniqueError(error)) {
          continue;
        }
        throw error;
      }
    }

    throw new BadRequestException('Unable to generate a unique certificate ID. Please retry.');
  }

  // ─── UPLOAD FILE ─────────────────────────────────────────────────────────────

  async bulkImport(
    files: BulkImportFile[],
    input: {
      certificateType?: string;
      relativePaths?: string[] | string;
    },
    userId: string,
    organizationId: string,
  ) {
    if (!files?.length) {
      throw new BadRequestException('Folder import requires files');
    }

    const relativePaths = Array.isArray(input.relativePaths)
      ? input.relativePaths
      : typeof input.relativePaths === 'string'
        ? [input.relativePaths]
        : [];
    const decoratedFiles: BulkImportFileWithPath[] = files.map((file, index) => ({
      ...file,
      relativePath: relativePaths[index] || file.originalname,
    }));
    const excelFile = decoratedFiles.find((file) => this.isExcelFile(file));
    if (!excelFile?.buffer?.length) {
      throw new BadRequestException('Folder import requires one .xlsx/.xls file');
    }

    const certificateFiles = decoratedFiles.filter((file) => this.isCertificateSourceFile(file));
    if (!certificateFiles.length) {
      throw new BadRequestException('Folder import requires certificate image/PDF files');
    }

    const rows = this.parseBulkStudentRows(excelFile);
    if (!rows.length) {
      throw new BadRequestException('Student Excel file has no valid rows');
    }

    const organization = await this.prisma.organization.findUnique({
      where: { id: organizationId },
      select: { name: true, code: true },
    });
    const usedFiles = new Set<string>();
    const results: Array<{
      rowNumber: number;
      candidateName: string;
      email?: string;
      fileName?: string;
      certificateId?: string;
      status: 'SUBMITTED' | 'FAILED';
      error?: string;
    }> = [];

    for (const row of rows) {
      const matchedFile = this.findBulkCertificateFile(row, certificateFiles, usedFiles);
      if (!matchedFile) {
        results.push({
          rowNumber: row.rowNumber,
          candidateName: row.candidateFullName,
          email: row.email,
          status: 'FAILED',
          error: 'No matching certificate file found',
        });
        continue;
      }

      usedFiles.add(matchedFile.relativePath);

      try {
        const normalizedType = (input.certificateType || row.certificateName || 'GENERIC')
          .trim()
          .toUpperCase();
        const certificateName = row.certificateName || this.defaultCertificateName(normalizedType);
        const certificateCode =
          row.certificateCode ||
          (normalizedType === 'TOEIC' ? 'TOEIC' : this.fileBaseName(matchedFile.originalname));
        const issueDate = row.issueDate || new Date().toISOString().slice(0, 10);
        const notesPayload: JsonRecord = {
          certificate_type: normalizedType,
          source: 'bulk_folder_import',
          student_email: row.email,
          student_phone: row.phone,
          source_file: matchedFile.relativePath,
          imported_at: new Date().toISOString(),
        };
        const notes = this.stringifyJson(notesPayload);
        const created = await this.create(
          {
            candidateFullName: row.candidateFullName,
            candidateCode: row.candidateCode || row.phone || row.email || undefined,
            certificateName,
            certificateCode,
            issuerName: organization?.name ?? 'CertChain Issuer',
            issueDate,
            expiryDate: row.expiryDate,
            score: row.score,
            notes,
          },
          organizationId,
          userId,
        );

        await this.uploadFile(created.certificateId, matchedFile, userId, organizationId);
        const ocrResult = await this.runOcr(created.certificateId, organizationId);
        const aiFingerprint =
          this.getAiOcrFingerprint(ocrResult.reviewedDataJson) ??
          this.getAiOcrFingerprint(ocrResult.extractedJson);
        const ocrReviewSeed = this.getOcrReviewSeed(ocrResult.extractedJson);
        const structuredData = this.getAiStructuredData(ocrResult.extractedJson);
        const reviewNotes = this.stringifyJson(
          this.buildCertificateNotes(notesPayload, structuredData, {
            importedFrom: excelFile.originalname,
          }),
        );
        const reviewIssueDate = row.issueDate ?? ocrReviewSeed.issueDate ?? issueDate;
        const reviewExpiryDate = row.expiryDate ?? ocrReviewSeed.expiryDate;
        const reviewIssuerName =
          ocrReviewSeed.issuerName ??
          organization?.name ??
          'CertChain Issuer';

        await this.saveOcrReview(
          created.certificateId,
          {
            candidateFullName:
              ocrReviewSeed.candidateFullName ??
              row.candidateFullName,
            candidateCode:
              row.candidateCode ||
              ocrReviewSeed.candidateCode ||
              row.phone ||
              row.email ||
              undefined,
            certificateName:
              row.certificateName ||
              ocrReviewSeed.certificateName ||
              certificateName,
            certificateCode:
              row.certificateCode ||
              (normalizedType === 'TOEIC' ? undefined : ocrReviewSeed.certificateCode) ||
              certificateCode,
            issuerName: reviewIssuerName,
            issueDate: reviewIssueDate,
            expiryDate: reviewExpiryDate,
            score: row.score || ocrReviewSeed.score,
            notes: reviewNotes,
            canonicalString: aiFingerprint?.canonicalString,
            hashSha256: aiFingerprint?.hash,
          },
          userId,
          organizationId,
        );
        await this.submitForApproval(created.certificateId, userId, organizationId);

        results.push({
          rowNumber: row.rowNumber,
          candidateName: row.candidateFullName,
          email: row.email,
          fileName: matchedFile.originalname,
          certificateId: created.certificateId,
          status: 'SUBMITTED',
        });
      } catch (error) {
        results.push({
          rowNumber: row.rowNumber,
          candidateName: row.candidateFullName,
          email: row.email,
          fileName: matchedFile.originalname,
          status: 'FAILED',
          error: this.toErrorMessage(error),
        });
      }
    }

    const submitted = results.filter((result) => result.status === 'SUBMITTED').length;

    return {
      totalRows: rows.length,
      submitted,
      failed: results.length - submitted,
      results,
    };
  }

  async previewOcr(
    file: { originalname: string; mimetype: string; size: number; buffer?: Buffer },
    certificateType?: string,
    organizationId?: string,
  ) {
    if (!file) throw new BadRequestException('File is required');
    if (!file.buffer?.length) {
      throw new BadRequestException('Uploaded file buffer is missing');
    }

    const aiResult = await this.aiOcr.verifyData({
      buffer: file.buffer,
      originalname: file.originalname,
      mimetype: file.mimetype,
      certificateType,
      promptTemplate: await this.getActivePromptTemplate(certificateType),
    });
    if (organizationId) {
      await this.assertNoDuplicateIssuedHash(organizationId, null, aiResult.hash);
    }

    return {
      rawText: aiResult.ocr_text,
      normalizedText: aiResult.normalized_text,
      canonicalString: aiResult.canonical_string,
      hash: aiResult.hash,
      confidenceScore: this.averageOcrConfidence(aiResult),
      certificateType: aiResult.certificate_type ?? certificateType ?? null,
      structuredData: aiResult.structured_data ?? null,
      suggestedFields: this.suggestCertificateFieldsFromAiResult(aiResult),
      suggestedFieldsSource: aiResult.structured_fields ? 'gemini' : 'rule_based',
      structuredFieldsError: aiResult.structured_fields_error ?? null,
    };
  }

  async uploadFile(
    id: string,
    file: { originalname: string; mimetype: string; size: number; buffer?: Buffer },
    userId: string,
    organizationId: string,
  ) {
    if (!file) throw new BadRequestException('File is required');
    if (!file.buffer?.length) {
      throw new BadRequestException('Uploaded file buffer is missing');
    }

    const cert = await this.findCertInOrg(id, organizationId);

    if (!['DRAFT', 'PENDING_OCR_REVIEW'].includes(cert.status)) {
      throw new BadRequestException('Cannot upload file at this stage');
    }

    const safeFileName = this.sanitizeFileName(file.originalname);
    const relativePath = join(this.getUploadDir(), cert.id, safeFileName);
    const fileUrl = `/${this.toUrlPath(relativePath)}`;
    const absolutePath = resolve(process.cwd(), relativePath);

    await mkdir(dirname(absolutePath), { recursive: true });
    await writeFile(absolutePath, file.buffer);

    // Xóa metadata và file cũ nếu có
    const oldFiles = await this.prisma.certificateFile.findMany({
      where: { certificateId: cert.id },
      select: { fileUrl: true },
    });
    await Promise.all(oldFiles.map((oldFile) => this.removeStoredFile(oldFile.fileUrl)));
    await this.prisma.certificateFile.deleteMany({ where: { certificateId: cert.id } });

    const certFile = await this.prisma.certificateFile.create({
      data: {
        certificateId: cert.id,
        fileName: safeFileName,
        fileUrl,
        fileType: file.mimetype,
        fileSize: file.size,
        uploadedById: userId,
      },
    });

    await this.prisma.certificate.update({
      where: { id: cert.id },
      data: { status: 'PENDING_OCR_REVIEW' },
    });

    return certFile;
  }

  // ─── OCR ──────────────────────────────────────────────────────────────────────

  async runOcr(id: string, organizationId: string) {
    const cert = await this.findCertInOrg(id, organizationId);

    if (cert.status !== 'PENDING_OCR_REVIEW') {
      throw new BadRequestException('Certificate must have a file uploaded first');
    }

    const uploadedFile = await this.prisma.certificateFile.findFirst({
      where: { certificateId: cert.id },
      orderBy: { uploadedAt: 'desc' },
    });

    if (!uploadedFile) {
      throw new BadRequestException('No certificate file found to run OCR');
    }

    let fileBuffer: Buffer;
    try {
      fileBuffer = await readFile(this.resolveStoredFilePath(uploadedFile.fileUrl));
    } catch {
      throw new BadRequestException('Uploaded certificate file is missing on server storage');
    }

    try {
      const certificateType = this.getCertificateTypeFromNotes(cert.notes);
      const aiResult = await this.aiOcr.verifyData({
        buffer: fileBuffer,
        originalname: uploadedFile.fileName,
        mimetype: uploadedFile.fileType,
        certificateType,
        promptTemplate: await this.getActivePromptTemplate(certificateType),
      });
      const confidenceScore = this.averageOcrConfidence(aiResult);
      const extractedJson = this.buildAiOcrJson(aiResult);
      await this.assertNoDuplicateIssuedHash(organizationId, cert.id, aiResult.hash);

      return this.prisma.certificateOcrResult.upsert({
        where: { certificateId: cert.id },
        update: {
          rawText: aiResult.ocr_text,
          extractedJson,
          ocrStatus: 'SUCCESS',
          confidenceScore,
        },
        create: {
          certificateId: cert.id,
          rawText: aiResult.ocr_text,
          extractedJson,
          ocrStatus: 'SUCCESS',
          confidenceScore,
        },
      });
    } catch (error) {
      const message = this.toErrorMessage(error);

      await this.prisma.certificateOcrResult.upsert({
        where: { certificateId: cert.id },
        update: {
          extractedJson: { source: 'PADDLEOCR_PRETRAINED', error: message },
          ocrStatus: 'FAILED',
          confidenceScore: null,
        },
        create: {
          certificateId: cert.id,
          extractedJson: { source: 'PADDLEOCR_PRETRAINED', error: message },
          ocrStatus: 'FAILED',
          confidenceScore: null,
        },
      });

      throw new BadRequestException(`AI OCR failed: ${message}`);
    }
  }

  // ─── OCR REVIEW ──────────────────────────────────────────────────────────────

  async saveOcrReview(
    id: string,
    dto: OcrReviewDto,
    userId: string,
    organizationId: string,
  ) {
    const cert = await this.findCertInOrg(id, organizationId);
    if (!['DRAFT', 'PENDING_OCR_REVIEW', 'PENDING_APPROVAL', 'REJECTED'].includes(cert.status)) {
      throw new BadRequestException('OCR data can only be edited before blockchain issuance.');
    }

    const blockchainRecord = await this.prisma.certificateBlockchainRecord.findUnique({
      where: { certificateId: cert.id },
      select: { txSignature: true, txStatus: true },
    });
    if (
      blockchainRecord &&
      (Boolean(blockchainRecord.txSignature) ||
        blockchainRecord.txStatus === 'PENDING' ||
        blockchainRecord.txStatus === 'CONFIRMED')
    ) {
      throw new BadRequestException('OCR data cannot be edited after blockchain submission.');
    }

    const reviewedDataJson = {
      candidateFullName: dto.candidateFullName,
      candidateCode: dto.candidateCode,
      certificateName: dto.certificateName,
      certificateCode: dto.certificateCode,
      issuerName: dto.issuerName,
      issueDate: dto.issueDate,
      expiryDate: dto.expiryDate,
      score: dto.score,
      notes: dto.notes,
      reviewedText: dto.reviewedText,
      canonicalString: dto.canonicalString
        ? this.normalizeFullOcrText(dto.canonicalString)
        : dto.reviewedText
          ? this.normalizeFullOcrText(dto.reviewedText)
          : undefined,
      hashSha256:
        dto.canonicalString || dto.reviewedText
          ? this.hashCanonicalData(
              this.normalizeFullOcrText(dto.canonicalString ?? dto.reviewedText ?? ''),
            )
          : dto.hashSha256,
    };

    const reviewedAt = new Date();

    const [, ocrResult] = await this.prisma.$transaction([
      this.prisma.certificate.update({
        where: { id: cert.id },
        data: {
          candidateFullName: dto.candidateFullName,
          candidateCode: dto.candidateCode,
          certificateName: dto.certificateName,
          certificateCode: dto.certificateCode,
          issuerName: dto.issuerName,
          issueDate: new Date(dto.issueDate),
          expiryDate: dto.expiryDate ? new Date(dto.expiryDate) : null,
          score: dto.score,
          notes: dto.notes,
        },
      }),
      this.prisma.certificateOcrResult.upsert({
        where: { certificateId: cert.id },
        update: {
          reviewedDataJson,
          reviewedById: userId,
          reviewedAt,
          ocrStatus: 'SUCCESS',
        },
        create: {
          certificateId: cert.id,
          reviewedDataJson,
          reviewedById: userId,
          reviewedAt,
          ocrStatus: 'SUCCESS',
        },
      }),
    ]);

    return ocrResult;
  }

  // ─── SUBMIT FOR APPROVAL ──────────────────────────────────────────────────────

  async submitForApproval(id: string, _userId: string, organizationId: string) {
    const cert = await this.findCertInOrg(id, organizationId);

    if (cert.status !== 'PENDING_OCR_REVIEW') {
      throw new BadRequestException('Certificate must be in PENDING_OCR_REVIEW status');
    }

    return this.prisma.certificate.update({
      where: { id: cert.id },
      data: { status: 'PENDING_APPROVAL' },
    });
  }

  async remove(id: string, organizationId: string) {
    const cert = await this.prisma.certificate.findFirst({
      where: this.certIdentifierWhere(id, organizationId),
      include: {
        files: { select: { fileUrl: true } },
        blockchainRecord: { select: { txStatus: true, txSignature: true } },
      },
    });

    if (!cert) throw new NotFoundException('Certificate not found');

    const deletableStatuses = ['DRAFT', 'PENDING_OCR_REVIEW', 'PENDING_APPROVAL', 'REJECTED'];
    if (!deletableStatuses.includes(cert.status)) {
      throw new BadRequestException('Only draft or pre-chain certificates can be deleted');
    }

    if (
      cert.blockchainRecord &&
      (cert.blockchainRecord.txStatus === 'PENDING' ||
        cert.blockchainRecord.txStatus === 'CONFIRMED' ||
        Boolean(cert.blockchainRecord.txSignature))
    ) {
      throw new BadRequestException('Certificates already submitted to blockchain cannot be deleted');
    }

    await this.prisma.$transaction([
      this.prisma.auditLog.updateMany({
        where: { certificateId: cert.id },
        data: { certificateId: null },
      }),
      this.prisma.certificate.delete({
        where: { id: cert.id },
      }),
    ]);

    await Promise.all(cert.files.map((file) => this.removeStoredFile(file.fileUrl)));

    return {
      message: 'Certificate deleted successfully',
      certificateId: cert.certificateId,
    };
  }

  // ─── APPROVE ─────────────────────────────────────────────────────────────────

  async approve(id: string, userId: string, organizationId: string) {
    const cert = await this.findCertInOrg(id, organizationId);

    if (cert.status !== 'PENDING_APPROVAL') {
      throw new BadRequestException('Certificate must be in PENDING_APPROVAL status');
    }

    return this.prisma.certificate.update({
      where: { id: cert.id },
      data: { status: 'APPROVED', approvedById: userId, approvedAt: new Date() },
    });
  }

  // ─── REJECT ──────────────────────────────────────────────────────────────────

  async reject(id: string, dto: RejectCertificateDto, userId: string, organizationId: string) {
    const cert = await this.findCertInOrg(id, organizationId);

    if (cert.status !== 'PENDING_APPROVAL') {
      throw new BadRequestException('Certificate must be in PENDING_APPROVAL status');
    }

    return this.prisma.certificate.update({
      where: { id: cert.id },
      data: {
        status: 'REJECTED',
        rejectedById: userId,
        rejectedAt: new Date(),
        rejectionReason: dto.reason,
      },
    });
  }

  // ─── FINALIZE (BLOCKCHAIN) ───────────────────────────────────────────────────

  async finalize(id: string, _userId: string, organizationId: string) {
    const cert = await this.findCertInOrg(id, organizationId);

    if (cert.status !== 'APPROVED') {
      throw new BadRequestException('Certificate must be APPROVED before finalize');
    }

    await this.billing.assertCanIssueCertificate(organizationId);

    const ocrResult = await this.prisma.certificateOcrResult.findUnique({
      where: { certificateId: cert.id },
    });
    const ocrFingerprint =
      this.getAiOcrFingerprint(ocrResult?.reviewedDataJson) ??
      this.getAiOcrFingerprint(ocrResult?.extractedJson);
    const canonicalData = ocrFingerprint?.canonicalString ?? this.buildCanonicalData(cert);
    const hashSha256 = ocrFingerprint?.hash ?? this.hashCanonicalData(canonicalData);
    await this.assertNoDuplicateIssuedHash(organizationId, cert.id, hashSha256);
    const submittedAt = new Date();
    const issuerWalletAddress = this.solana.getIssuerWalletAddress();
    const signaturePayload = this.buildIssuerSignaturePayload({
      certificateId: cert.certificateId,
      hashSha256,
      canonicalData,
      issuerWalletAddress,
      issuedAt: cert.issueDate,
    });
    const issuerSignature = this.solana.signMessage(this.canonicalJson(signaturePayload));
    const signatureAlgorithm = 'ed25519-solana-base64-v1';
    const publicVerifyToken = this.buildPublicVerifyToken({
      certificateId: cert.certificateId,
      hashSha256,
      issuerSignature,
      issuedAt: submittedAt,
    });
    if (!publicVerifyToken) {
      throw new BadRequestException('Unable to generate public verification token');
    }
    const publicVerifyTokenHash = this.hashCanonicalData(publicVerifyToken);
    const organization = await this.prisma.organization.findUnique({
      where: { id: organizationId },
      select: { name: true, code: true },
    });

    await this.prisma.$transaction([
      this.prisma.certificate.update({
        where: { id: cert.id },
        data: { status: 'ISSUING' },
      }),
      this.prisma.certificateBlockchainRecord.upsert({
        where: { certificateId: cert.id },
        update: {
          canonicalData,
          hashSha256,
          network: this.solana.getStatus().network,
          issuerWalletAddress,
          issuerSignature,
          signaturePayload,
          signatureAlgorithm,
          publicVerifyTokenHash,
          publicVerifyTokenStatus: 'ACTIVE',
          publicVerifyTokenIssuedAt: submittedAt,
          publicVerifyTokenConsumedAt: null,
          txSignature: null,
          txStatus: 'PENDING',
          submittedAt,
          confirmedAt: null,
          errorMessage: null,
        },
        create: {
          certificateId: cert.id,
          canonicalData,
          hashSha256,
          network: this.solana.getStatus().network,
          issuerWalletAddress,
          issuerSignature,
          signaturePayload,
          signatureAlgorithm,
          publicVerifyTokenHash,
          publicVerifyTokenStatus: 'ACTIVE',
          publicVerifyTokenIssuedAt: submittedAt,
          publicVerifyTokenConsumedAt: null,
          txSignature: null,
          txStatus: 'PENDING',
          submittedAt,
          confirmedAt: null,
        },
      }),
    ]);

    try {
      const chainResult = await this.solana.issueCertificate({
        certificateId: cert.certificateId,
        certificateHash: hashSha256,
        metadataUri: this.buildMetadataUri(cert.certificateId),
        candidateRef: this.buildCandidateRef(cert),
        issuedAt: cert.issueDate,
        issuerName: (organization?.name ?? cert.issuerName).slice(0, 100),
        issuerCode: (organization?.code ?? cert.certificateCode ?? 'CERTCHAIN').slice(0, 32),
      });

      await this.prisma.$transaction([
        this.prisma.certificate.update({
          where: { id: cert.id },
          data: { status: 'ISSUED' },
        }),
        this.prisma.certificateBlockchainRecord.update({
          where: { certificateId: cert.id },
          data: {
            network: chainResult.network,
            issuerWalletAddress: chainResult.issuerWalletAddress,
            issuerSignature,
            signaturePayload,
            signatureAlgorithm,
            publicVerifyTokenHash,
            publicVerifyTokenStatus: 'ACTIVE',
            publicVerifyTokenIssuedAt: submittedAt,
            publicVerifyTokenConsumedAt: null,
            txSignature: chainResult.txSignature,
            txStatus: 'CONFIRMED',
            confirmedAt: new Date(),
            errorMessage: null,
          },
        }),
      ]);

      const delivery = await this.deliverIssuedCertificate(cert.id, {
        certificateId: cert.certificateId,
        hashSha256,
        issuerWalletAddress: chainResult.issuerWalletAddress,
        issuerSignature,
        signatureAlgorithm,
        publicVerifyToken,
      }).catch((error: unknown): IssuedCertificateDeliveryResult => ({
        emailSent: false,
        reason: this.toErrorMessage(error),
      }));

      return {
        id: cert.certificateId,
        hashSha256,
        txSignature: chainResult.txSignature,
        canonicalData,
        network: chainResult.network,
        issuerWalletAddress: chainResult.issuerWalletAddress,
        issuerSignature,
        signaturePayload,
        signatureAlgorithm,
        publicVerifyToken,
        publicVerifyTokenStatus: 'ACTIVE',
        issuerConfigAddress: chainResult.issuerConfigAddress,
        certificateRecordAddress: chainResult.certificateRecordAddress,
        explorerUrl: chainResult.explorerUrl,
        delivery,
      };
    } catch (error) {
      const message = this.toErrorMessage(error);

      await this.prisma.$transaction([
        this.prisma.certificate.update({
          where: { id: cert.id },
          data: { status: 'APPROVED' },
        }),
        this.prisma.certificateBlockchainRecord.update({
          where: { certificateId: cert.id },
          data: {
            txStatus: 'FAILED',
            errorMessage: message,
            confirmedAt: null,
          },
        }),
      ]);

      throw new BadRequestException(`Blockchain finalize failed: ${message}`);
    }
  }

  // ─── REVOKE ──────────────────────────────────────────────────────────────────

  async revoke(id: string, dto: RevokeCertificateDto, userId: string, organizationId: string) {
    const cert = await this.findCertInOrg(id, organizationId);

    if (cert.status !== 'ISSUED') {
      throw new BadRequestException('Only ISSUED certificates can be revoked');
    }

    const revokedAt = new Date();

    try {
      const chainResult = await this.solana.revokeCertificate({
        certificateId: cert.certificateId,
        reason: dto.reason,
        revokedAt,
      });

      await this.prisma.$transaction([
        this.prisma.certificate.update({
          where: { id: cert.id },
          data: {
            status: 'REVOKED',
            revokedById: userId,
            revokedAt,
            revocationReason: dto.reason,
          },
        }),
        this.prisma.certificateBlockchainRecord.update({
          where: { certificateId: cert.id },
          data: {
            network: chainResult.network,
            issuerWalletAddress: chainResult.issuerWalletAddress,
            txSignature: chainResult.txSignature,
            txStatus: 'CONFIRMED',
            publicVerifyTokenStatus: 'REVOKED',
            confirmedAt: new Date(),
            errorMessage: null,
          },
        }),
      ]);

      return {
        message: 'Certificate revoked successfully',
        txSignature: chainResult.txSignature,
        explorerUrl: chainResult.explorerUrl,
      };
    } catch (error) {
      const message = this.toErrorMessage(error);

      await this.prisma.certificateBlockchainRecord.updateMany({
        where: { certificateId: cert.id },
        data: { txStatus: 'FAILED', errorMessage: message },
      });

      throw new BadRequestException(`Blockchain revoke failed: ${message}`);
    }
  }

  // ─── HELPERS ─────────────────────────────────────────────────────────────────

  private buildCanonicalData(cert: {
    candidateFullName: string;
    issueDate: Date;
    issuerName: string;
    certificateName: string;
  }) {
    const issueDate = cert.issueDate.toISOString().split('T')[0];
    return [
      `candidate_name=${this.normalizeCanonical(cert.candidateFullName)}`,
      `issued_at=${issueDate}`,
      `issuer_name=${this.normalizeCanonical(cert.issuerName)}`,
      `program_name=${this.normalizeCanonical(cert.certificateName)}`,
    ].join('|');
  }

  private normalizeCanonical(value: string) {
    return value.trim().toLowerCase().replace(/\s+/g, ' ');
  }

  private normalizeFullOcrText(value: string) {
    return value
      .split(/\r?\n/)
      .map((line) => line.trim().toLowerCase().replace(/\s+/g, ' '))
      .filter(Boolean)
      .join('\n');
  }

  private hashCanonicalData(canonicalData: string) {
    return crypto.createHash('sha256').update(canonicalData).digest('hex');
  }

  async regeneratePublicVerifyToken(id: string, organizationId: string) {
    const cert = await this.prisma.certificate.findFirst({
      where: this.certIdentifierWhere(id, organizationId),
      include: { blockchainRecord: true },
    });

    if (!cert) throw new NotFoundException('Certificate not found');
    if (cert.status !== 'ISSUED') {
      throw new BadRequestException('Only ISSUED certificates can regenerate a public QR token');
    }
    if (!cert.blockchainRecord?.issuerSignature) {
      throw new BadRequestException('Certificate issuer signature is missing');
    }

    const issuedAt = new Date();
    const publicVerifyToken = this.buildPublicVerifyToken({
      certificateId: cert.certificateId,
      hashSha256: cert.blockchainRecord.hashSha256,
      issuerSignature: cert.blockchainRecord.issuerSignature,
      issuedAt,
    });
    if (!publicVerifyToken) {
      throw new BadRequestException('Unable to generate public verification token');
    }

    await this.prisma.certificateBlockchainRecord.update({
      where: { certificateId: cert.id },
      data: {
        publicVerifyTokenHash: this.hashCanonicalData(publicVerifyToken),
        publicVerifyTokenStatus: 'ACTIVE',
        publicVerifyTokenIssuedAt: issuedAt,
        publicVerifyTokenConsumedAt: null,
      },
    });

    return {
      certificateId: cert.certificateId,
      publicVerifyToken,
      publicVerifyTokenStatus: 'ACTIVE',
      publicVerifyTokenIssuedAt: issuedAt,
    };
  }

  private buildPublicVerifyToken(input: {
    certificateId: string;
    hashSha256: string;
    issuerSignature: string | null;
    issuedAt: Date | null;
  }) {
    if (!input.issuerSignature || !input.issuedAt) return null;

    const secret = this.config.get<string>('PUBLIC_VERIFY_TOKEN_SECRET') ??
      this.config.get<string>('JWT_ACCESS_SECRET', 'certchain_local_access_secret');

    return crypto
      .createHmac('sha256', secret)
      .update(
        [
          input.certificateId,
          input.hashSha256,
          input.issuerSignature,
          input.issuedAt.toISOString(),
        ].join('|'),
      )
      .digest('base64url');
  }

  private buildActivePublicVerifyToken(
    certificateId: string,
    blockchainRecord: {
      hashSha256: string;
      issuerSignature: string | null;
      publicVerifyTokenHash: string | null;
      publicVerifyTokenStatus: string;
      publicVerifyTokenIssuedAt: Date | null;
    },
  ) {
    if (
      !blockchainRecord.publicVerifyTokenHash ||
      blockchainRecord.publicVerifyTokenStatus === 'REVOKED'
    ) {
      return null;
    }

    const token = this.buildPublicVerifyToken({
      certificateId,
      hashSha256: blockchainRecord.hashSha256,
      issuerSignature: blockchainRecord.issuerSignature,
      issuedAt: blockchainRecord.publicVerifyTokenIssuedAt,
    });

    if (!token || this.hashCanonicalData(token) !== blockchainRecord.publicVerifyTokenHash) {
      return null;
    }

    return token;
  }

  private async deliverIssuedCertificate(
    certificateDbId: string,
    input: {
      certificateId: string;
      hashSha256: string;
      issuerWalletAddress: string;
      issuerSignature: string | null;
      signatureAlgorithm: string;
      publicVerifyToken: string;
    },
  ): Promise<IssuedCertificateDeliveryResult> {
    const cert = await this.prisma.certificate.findUnique({
      where: { id: certificateDbId },
      include: {
        files: { orderBy: { uploadedAt: 'desc' }, take: 1 },
        organization: { select: { name: true, email: true } },
      },
    });

    if (!cert) return { emailSent: false, reason: 'Certificate not found after finalize' };

    const notes = this.parseNotesJson(cert.notes);
    const studentEmail = this.getStringNote(notes, 'student_email');
    if (!studentEmail) {
      return { emailSent: false, reason: 'Student email is missing' };
    }

    const sourceFile = cert.files[0];
    if (!sourceFile) {
      return { emailSent: false, studentEmail, reason: 'Certificate source file is missing' };
    }
    if (!sourceFile.fileType.startsWith('image/')) {
      return {
        emailSent: false,
        studentEmail,
        reason: 'Issued QR email currently supports image certificates only',
      };
    }

    const qrPayload = this.buildPublicQrPayload(input);
    const issuedFile = await this.createIssuedCertificateImage(cert.id, sourceFile, qrPayload);
    await this.prisma.certificate.update({
      where: { id: cert.id },
      data: {
        notes: this.stringifyJson({
          ...notes,
          issued_file_url: issuedFile.fileUrl,
          issued_file_generated_at: new Date().toISOString(),
        }),
      },
    });

    const transporter = this.getMailTransporter();
    if (!transporter) {
      return {
        emailSent: false,
        studentEmail,
        issuedFileUrl: issuedFile.fileUrl,
        reason: 'SMTP is not configured',
      };
    }

    const from = this.config.get<string>('SMTP_FROM') ??
      this.config.get<string>('SMTP_USER') ??
      'CertChain <no-reply@certchain.local>';
    const subject = `CertChain issued certificate ${cert.certificateId}`;

    await transporter.sendMail({
      from,
      to: studentEmail,
      subject,
      html: [
        `<p>Xin chào ${this.escapeHtml(cert.candidateFullName)},</p>`,
        '<p>Chứng chỉ của bạn đã được phát hành trên CertChain.</p>',
        '<p>File đính kèm là bản chứng chỉ có QR xác thực CertChain. Khi cần xác minh, vui lòng upload đúng file này tại trang Verify.</p>',
        `<p><b>Certificate ID:</b> ${this.escapeHtml(cert.certificateId)}</p>`,
      ].join(''),
      attachments: [
        {
          filename: issuedFile.fileName,
          path: issuedFile.absolutePath,
          contentType: 'image/png',
        },
      ],
    });

    await this.prisma.certificate.update({
      where: { id: cert.id },
      data: {
        notes: this.stringifyJson({
          ...notes,
          issued_file_url: issuedFile.fileUrl,
          issued_file_generated_at: new Date().toISOString(),
          issued_email_sent_to: studentEmail,
          issued_email_sent_at: new Date().toISOString(),
        }),
      },
    });

    return {
      emailSent: true,
      studentEmail,
      issuedFileUrl: issuedFile.fileUrl,
    };
  }

  private buildPublicQrPayload(input: {
    certificateId: string;
    hashSha256: string;
    issuerWalletAddress: string;
    issuerSignature: string | null;
    signatureAlgorithm: string;
    publicVerifyToken: string;
  }) {
    return JSON.stringify({
      type: 'CERTCHAIN_VERIFY',
      version: 1,
      certificateId: input.certificateId,
      hash: input.hashSha256,
      issuerWallet: input.issuerWalletAddress,
      issuerSignature: input.issuerSignature,
      signatureAlgorithm: input.signatureAlgorithm,
      publicVerifyToken: input.publicVerifyToken,
    });
  }

  private async createIssuedCertificateImage(
    certificateDbId: string,
    sourceFile: { fileName: string; fileUrl: string },
    qrPayload: string,
  ) {
    const sharpFactory: any = sharp;
    const sourcePath = this.resolveStoredFilePath(sourceFile.fileUrl);
    const image = sharpFactory(sourcePath).rotate();
    const metadata = await image.metadata();
    const width = metadata.width;
    const height = metadata.height;
    if (!width || !height) {
      throw new BadRequestException('Unable to read certificate image dimensions');
    }

    const qrSize = Math.max(180, Math.min(340, Math.round(width * 0.16)));
    const margin = Math.max(24, Math.round(qrSize * 0.14));
    const bandHeight = qrSize + margin * 2;
    const qrBuffer = await QRCode.toBuffer(qrPayload, {
      type: 'png',
      width: qrSize,
      margin: 1,
      errorCorrectionLevel: 'M',
    });
    const sourceBuffer = await image.png().toBuffer();
    const outputBuffer = await sharpFactory({
      create: {
        width,
        height: height + bandHeight,
        channels: 4,
        background: { r: 255, g: 255, b: 255, alpha: 1 },
      },
    })
      .composite([
        { input: sourceBuffer, left: 0, top: 0 },
        {
          input: qrBuffer,
          left: width - qrSize - margin,
          top: height + margin,
        },
      ])
      .png()
      .toBuffer();

    const fileName = `${this.fileBaseName(sourceFile.fileName)}-certchain.png`;
    const relativePath = join(this.getUploadDir(), certificateDbId, 'issued', fileName);
    const absolutePath = resolve(process.cwd(), relativePath);
    await mkdir(dirname(absolutePath), { recursive: true });
    await writeFile(absolutePath, outputBuffer);

    return {
      fileName,
      fileUrl: `/${this.toUrlPath(relativePath)}`,
      absolutePath,
    };
  }

  private parseNotesJson(notes?: string | null) {
    if (!notes) return {};

    try {
      const parsed = JSON.parse(notes) as Record<string, unknown>;
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
    } catch {
      return {};
    }
  }

  private getStringNote(notes: Record<string, unknown>, key: string) {
    const value = notes[key];
    return typeof value === 'string' && value.trim() ? value.trim() : undefined;
  }

  private getMailTransporter() {
    if (this.mailTransporter !== undefined) return this.mailTransporter;

    const host = this.config.get<string>('SMTP_HOST');
    const port = Number(this.config.get<string>('SMTP_PORT', '587'));
    const user = this.config.get<string>('SMTP_USER');
    const pass = this.config.get<string>('SMTP_PASS');

    if (!host || !Number.isFinite(port) || !user || !pass) {
      this.mailTransporter = null;
      return this.mailTransporter;
    }

    const secureConfig = this.config.get<string>('SMTP_SECURE');
    const secure = secureConfig !== undefined ? secureConfig === 'true' : port === 465;

    this.mailTransporter = nodemailer.createTransport({
      host,
      port,
      secure,
      auth: { user, pass },
    });

    return this.mailTransporter;
  }

  private escapeHtml(value: string) {
    return value
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  private buildAiOcrJson(aiResult: AiOcrVerifyDataResponse) {
    return JSON.parse(JSON.stringify({
      source: 'PADDLEOCR_PRETRAINED',
      fileType: aiResult.file_type,
      hash: aiResult.hash,
      canonicalString: aiResult.canonical_string,
      normalizedText: aiResult.normalized_text,
      itemCount: aiResult.ocr_items.length,
      previewText: aiResult.ocr_text.split('\n').slice(0, 20).join('\n'),
      certificateType: aiResult.certificate_type ?? null,
      structuredData: aiResult.structured_data ?? null,
      structuredFields: aiResult.structured_fields ?? null,
      structuredFieldsSource: aiResult.structured_fields_source ?? null,
      structuredFieldsError: aiResult.structured_fields_error ?? null,
      suggestedFields: this.suggestCertificateFieldsFromAiResult(aiResult),
    }));
  }

  async getAvailableCertificateTypes() {
    const templates = await this.prisma.certificatePromptTemplate.findMany({
      where: { isActive: true },
      orderBy: [{ certificateType: 'asc' }],
      select: {
        certificateType: true,
        displayName: true,
      },
    });

    if (!templates.length) {
      return fallbackCertificateTypes;
    }

    return templates.map((template) => ({
      certificateType: template.certificateType,
      displayName: template.displayName,
      description: this.describeCertificateType(template.certificateType, template.displayName),
    }));
  }

  private suggestCertificateFieldsFromAiResult(aiResult: AiOcrVerifyDataResponse) {
    return this.mergeSuggestedFields(
      this.normalizeAiStructuredFields(aiResult.structured_fields),
      this.suggestCertificateFields(aiResult.ocr_text),
    );
  }

  private getCertificateTypeFromNotes(notes?: string | null) {
    if (!notes) return undefined;

    try {
      const parsed = JSON.parse(notes) as { certificate_type?: unknown; certificateType?: unknown };
      const value = parsed.certificate_type ?? parsed.certificateType;
      return typeof value === 'string' && value.trim() ? value.trim() : undefined;
    } catch {
      return undefined;
    }
  }

  private async assertNoDuplicateIssuedHash(
    organizationId: string,
    currentCertificateId: string | null,
    hashSha256: string | null | undefined,
  ) {
    const normalizedHash = (hashSha256 || '').trim();
    if (!normalizedHash) return;

    const duplicate = await this.prisma.certificateBlockchainRecord.findFirst({
      where: {
        hashSha256: normalizedHash,
        txStatus: { not: 'FAILED' },
        certificate: {
          is: {
            organizationId,
            ...(currentCertificateId ? { id: { not: currentCertificateId } } : {}),
            status: { notIn: ['REJECTED', 'REVOKED'] },
          },
        },
      },
      select: {
        txStatus: true,
        certificate: {
          select: {
            certificateId: true,
            candidateFullName: true,
            certificateName: true,
            status: true,
          },
        },
      },
    });

    if (!duplicate) return;

    throw new BadRequestException(
      `Duplicate certificate content detected. This OCR hash was already issued as ${duplicate.certificate.certificateId} for ${duplicate.certificate.candidateFullName}.`,
    );
  }

  private async getActivePromptTemplate(certificateType?: string | null) {
    const normalizedType = (certificateType || '').trim().toUpperCase();
    if (!normalizedType) return undefined;

    const template = await this.prisma.certificatePromptTemplate.findUnique({
      where: { certificateType: normalizedType },
      select: { promptText: true, isActive: true },
    });

    if (!template?.isActive) return undefined;
    if (normalizedType === 'TOEIC' && !template.promptText.includes('listening_abilities')) {
      return `${template.promptText}

Additional TOEIC extraction requirements:
- TOEIC certificates usually do not contain a certificate code. Do not copy candidateCode/identification_number into certificateCode.
- Return structured_data.identification_number from the Identification Number beside the candidate profile block.
- Return structured_data.listening_score from the LISTENING "Your score" value.
- Return structured_data.reading_score from the READING "Your score" value.
- Return structured_data.total_score from the TOTAL SCORE value.
- Return structured_data.listening_abilities in this fixed TOEIC order: short spoken gist/context, extended spoken gist/context, details in short spoken texts, details in extended spoken texts.
- Return structured_data.reading_abilities in this fixed TOEIC order: inferences, specific information, connect information across texts, vocabulary, grammar.
- Each ability item must contain {"ability": string, "percent_correct": number or null}.
- Extract only the lower ABILITIES MEASURED percent values when visible. If uncertain, use null so staff can review it.`;
    }
    return template.promptText;
  }

  private normalizeAiStructuredFields(fields?: Record<string, AiOcrStructuredField | null> | null) {
    if (!fields || typeof fields !== 'object' || Array.isArray(fields)) {
      return {};
    }

    const allowed = [
      'candidateFullName',
      'candidateCode',
      'certificateName',
      'certificateCode',
      'issuerName',
      'issueDate',
      'expiryDate',
      'score',
    ];
    const normalized: CertificateSuggestedFields = {};

    for (const key of allowed) {
      const field = fields[key];
      if (!field || typeof field !== 'object') continue;

      const value = typeof field.value === 'string' ? field.value : '';
      const confidence = Number.isFinite(Number(field.confidence))
        ? Math.max(0, Math.min(1, Number(field.confidence)))
        : 0.82;
      const source = typeof field.source === 'string' && field.source.trim()
        ? field.source
        : 'gemini_text_extraction';

      normalized[key] = this.fieldSuggestion(value, confidence, source);
    }

    return normalized;
  }

  private mergeSuggestedFields(
    primary: CertificateSuggestedFields,
    fallback: CertificateSuggestedFields,
  ) {
    return {
      candidateFullName: primary.candidateFullName ?? fallback.candidateFullName,
      candidateCode: primary.candidateCode ?? fallback.candidateCode,
      certificateName: primary.certificateName ?? fallback.certificateName,
      certificateCode: primary.certificateCode ?? fallback.certificateCode,
      issuerName: primary.issuerName ?? fallback.issuerName,
      issueDate: primary.issueDate ?? fallback.issueDate,
      expiryDate: primary.expiryDate ?? fallback.expiryDate,
      score: primary.score ?? fallback.score,
    };
  }

  private suggestCertificateFields(rawText: string) {
    const lines = rawText
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);
    const text = lines.join('\n');

    return {
      candidateFullName: this.fieldSuggestion(
        this.findByLabels(text, [
          'candidate full name',
          'candidate name',
          'student name',
          'full name',
          'name',
          'ho va ten',
          'ten hoc vien',
          'ten sinh vien',
        ]) ?? this.findNameAfterCertificatePhrase(lines),
        0.78,
        'label_or_context',
      ),
      candidateCode: this.fieldSuggestion(
        this.findByLabels(text, [
          'candidate id',
          'student code',
          'student id',
          'ma hoc vien',
          'ma sinh vien',
          'id',
        ]),
        0.82,
        'label',
      ),
      certificateName: this.fieldSuggestion(
        this.findByLabels(text, [
          'certificate name',
          'program name',
          'course name',
          'certification',
          'ten chung chi',
          'khoa hoc',
        ]) ?? this.findCertificateTitle(lines),
        0.74,
        'label_or_title',
      ),
      certificateCode: this.fieldSuggestion(
        this.findByLabels(text, [
          'certificate id',
          'certificate code',
          'cert id',
          'cert code',
          'serial',
          'so chung chi',
          'ma chung chi',
        ]) ?? this.findCodeLikeValue(text),
        0.86,
        'label_or_pattern',
      ),
      issuerName: this.fieldSuggestion(
        this.findByLabels(text, [
          'issuer',
          'issued by',
          'organization',
          'provider',
          'don vi cap',
          'to chuc cap',
          'truong',
        ]),
        0.82,
        'label',
      ),
      issueDate: this.fieldSuggestion(
        this.normalizeOcrDate(
          this.findByLabels(text, [
            'issue date',
            'issued on',
            'date of issue',
            'ngay cap',
            'ngay',
          ]) ?? this.findDateLikeValue(text),
        ),
        0.86,
        'label_or_pattern',
      ),
      expiryDate: this.fieldSuggestion(
        this.normalizeOcrDate(
          this.findByLabels(text, [
            'expiry date',
            'expiration date',
            'valid until',
            'expires on',
            'ngay het han',
            'co gia tri den',
          ]),
        ),
        0.8,
        'label',
      ),
      score: this.fieldSuggestion(
        this.findByLabels(text, [
          'score',
          'grade',
          'result',
          'diem',
          'xep loai',
          'ket qua',
        ]),
        0.76,
        'label',
      ),
    };
  }

  private fieldSuggestion(value: string | null | undefined, confidence: number, source: string) {
    const cleaned = value?.trim().replace(/\s+/g, ' ');
    if (!cleaned) return null;
    return { value: cleaned, confidence, source };
  }

  private findByLabels(text: string, labels: string[]) {
    for (const label of labels) {
      const escaped = label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const regex = new RegExp(`(?:^|\\n)\\s*${escaped}\\s*[:\\-–]?\\s*([^\\n]+)`, 'i');
      const match = text.match(regex);
      const value = match?.[1]?.trim();
      if (value) return value;
    }
    return null;
  }

  private findNameAfterCertificatePhrase(lines: string[]) {
    const phraseIndex = lines.findIndex((line) =>
      /certif(?:y|ies)|chung nhan|trao cho|awarded to/i.test(line),
    );
    if (phraseIndex < 0) return null;

    return lines
      .slice(phraseIndex + 1, phraseIndex + 4)
      .find((line) => this.looksLikePersonName(line)) ?? null;
  }

  private findCertificateTitle(lines: string[]) {
    return lines.find((line) =>
      /certificate|certification|chung chi|completion|achievement/i.test(line),
    ) ?? null;
  }

  private findCodeLikeValue(text: string) {
    return text.match(/\b[A-Z]{2,}[-_ ]?\d{4}[-_ ]?\d{2,}\b/i)?.[0] ?? null;
  }

  private findDateLikeValue(text: string) {
    return text.match(/\b\d{4}[-/.]\d{1,2}[-/.]\d{1,2}\b/)?.[0] ??
      text.match(/\b\d{1,2}[-/.]\d{1,2}[-/.]\d{4}\b/)?.[0] ??
      null;
  }

  private normalizeOcrDate(value: string | null | undefined) {
    if (!value) return null;
    const trimmed = value.trim();
    const yyyyFirst = trimmed.match(/\b(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})\b/);
    if (yyyyFirst) {
      return `${yyyyFirst[1]}-${yyyyFirst[2].padStart(2, '0')}-${yyyyFirst[3].padStart(2, '0')}`;
    }
    const ddFirst = trimmed.match(/\b(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})\b/);
    if (ddFirst) {
      return `${ddFirst[3]}-${ddFirst[2].padStart(2, '0')}-${ddFirst[1].padStart(2, '0')}`;
    }
    return null;
  }

  private looksLikePersonName(value: string) {
    const words = value.trim().split(/\s+/);
    return words.length >= 2 && words.length <= 6 && words.every((word) => /^[\p{L}'.-]+$/u.test(word));
  }

  private getAiOcrFingerprint(value: unknown): null | { canonicalString: string; hash: string } {
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      return null;
    }

    const data = value as Record<string, unknown>;
    const canonicalString = data.canonicalString;
    const hash = data.hash ?? data.hashSha256;

    if (typeof canonicalString !== 'string' || typeof hash !== 'string') {
      return null;
    }

    if (!canonicalString.trim() || !/^[a-f0-9]{64}$/i.test(hash)) {
      return null;
    }

    return { canonicalString, hash: hash.toLowerCase() };
  }

  private getAiStructuredData(value: unknown): JsonRecord {
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      return {};
    }

    const data = value as JsonRecord;
    const structuredData = data.structuredData ?? data.structured_data;
    if (!structuredData || typeof structuredData !== 'object' || Array.isArray(structuredData)) {
      return {};
    }

    return structuredData as JsonRecord;
  }

  private buildCertificateNotes(
    baseNotes: JsonRecord,
    structuredData: JsonRecord,
    extra?: { importedFrom?: string },
  ) {
    const certificateType = this.readUnknownString(
      structuredData.certificate_type ?? baseNotes.certificate_type,
    )?.toUpperCase();
    const notes: JsonRecord = {
      ...baseNotes,
      ...(extra?.importedFrom ? { imported_from: extra.importedFrom } : {}),
    };

    if (certificateType === 'TOEIC') {
      const listeningAbilities = this.normalizeToeicAbilities(
        structuredData.listening_abilities,
        TOEIC_LISTENING_ABILITIES,
      );
      const readingAbilities = this.normalizeToeicAbilities(
        structuredData.reading_abilities,
        TOEIC_READING_ABILITIES,
      );

      return {
        ...notes,
        certificate_type: 'TOEIC',
        identification_number:
          this.readUnknownString(structuredData.identification_number) ??
          this.readUnknownString(structuredData.registration_no) ??
          notes.identification_number ??
          notes.registration_no,
        listening_score: this.readUnknownNumber(structuredData.listening_score),
        reading_score: this.readUnknownNumber(structuredData.reading_score),
        total_score: this.readUnknownNumber(structuredData.total_score),
        issuing_organization:
          this.readUnknownString(structuredData.issuing_organization) ?? notes.issuing_organization,
        toeic_abilities: {
          listening: listeningAbilities,
          reading: readingAbilities,
        },
      };
    }

    return notes;
  }

  private normalizeToeicAbilities(value: unknown, labels: string[]) {
    if (!Array.isArray(value)) {
      return labels.map((ability) => ({ ability, percent_correct: null }));
    }

    const parsed = value
      .map((item, index) => {
        if (typeof item === 'number' || typeof item === 'string') {
          return {
            ability: labels[index] ?? `Ability ${index + 1}`,
            percent_correct: this.readUnknownNumber(item) ?? null,
          };
        }
        if (!item || typeof item !== 'object' || Array.isArray(item)) {
          return {
            ability: labels[index] ?? `Ability ${index + 1}`,
            percent_correct: null,
          };
        }
        const record = item as JsonRecord;
        const ability = labels[index] ?? this.readUnknownString(record.ability ?? record.label ?? record.description);
        const percent = this.readUnknownNumber(
          record.percent_correct ?? record.percentCorrect ?? record.percent,
        );
        return {
          ability,
          percent_correct: percent ?? null,
        };
      })
      .filter(Boolean);

    return labels.map((ability, index) => {
      const row = parsed[index] as { ability?: string; percent_correct?: number | null } | undefined;
      return {
        ability,
        percent_correct: row?.percent_correct ?? null,
      };
    });
  }

  private getOcrReviewSeed(value: unknown): OcrReviewSeed {
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      return {};
    }

    const data = value as Record<string, unknown>;
    const suggestedFields =
      data.suggestedFields && typeof data.suggestedFields === 'object' && !Array.isArray(data.suggestedFields)
        ? data.suggestedFields as Record<string, unknown>
        : {};
    const structuredData =
      data.structuredData && typeof data.structuredData === 'object' && !Array.isArray(data.structuredData)
        ? data.structuredData as Record<string, unknown>
        : {};
    const certificateType = this.readUnknownString(structuredData.certificate_type)?.toUpperCase();
    const scores =
      structuredData.scores && typeof structuredData.scores === 'object' && !Array.isArray(structuredData.scores)
        ? structuredData.scores as Record<string, unknown>
        : {};

    const issueDate = this.normalizeOcrDate(
      this.readSuggestedFieldValue(suggestedFields, 'issueDate') ??
      this.readUnknownString(structuredData.test_date),
    ) ?? undefined;
    const validityYears = this.readUnknownNumber(structuredData.validity_years);
    const expiryDate = this.normalizeOcrDate(
      this.readSuggestedFieldValue(suggestedFields, 'expiryDate') ??
      this.readUnknownString(structuredData.valid_until),
    ) ?? this.addYearsToDate(issueDate, validityYears);

    return {
      candidateFullName:
        this.readSuggestedFieldValue(suggestedFields, 'candidateFullName') ??
        this.readUnknownString(structuredData.candidate_name),
      candidateCode:
        this.readSuggestedFieldValue(suggestedFields, 'candidateCode') ??
        this.readUnknownString(structuredData.identification_number) ??
        this.readUnknownString(structuredData.registration_no) ??
        this.readUnknownString(structuredData.candidate_no) ??
        this.readUnknownString(structuredData.admission_ticket_no),
      certificateName: this.readSuggestedFieldValue(suggestedFields, 'certificateName'),
      certificateCode: certificateType === 'TOEIC'
        ? undefined
        : this.readSuggestedFieldValue(suggestedFields, 'certificateCode') ??
          this.readUnknownString(structuredData.registration_no) ??
          this.readUnknownString(structuredData.admission_ticket_no) ??
          this.readUnknownString(structuredData.candidate_no),
      issuerName:
        this.readSuggestedFieldValue(suggestedFields, 'issuerName') ??
        this.readUnknownString(structuredData.issuing_organization),
      issueDate,
      expiryDate,
      score:
        this.readSuggestedFieldValue(suggestedFields, 'score') ??
        this.readUnknownString(structuredData.total_score) ??
        this.readUnknownString(scores.total),
    };
  }

  private readSuggestedFieldValue(fields: Record<string, unknown>, key: string) {
    const value = fields[key];
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      return undefined;
    }

    return this.readUnknownString((value as Record<string, unknown>).value);
  }

  private readUnknownString(value: unknown) {
    if (value === null || value === undefined) return undefined;
    const cleaned = String(value).trim().replace(/\s+/g, ' ');
    return cleaned || undefined;
  }

  private readUnknownNumber(value: unknown) {
    const normalized = this.readUnknownString(value);
    if (!normalized) return undefined;
    const parsed = Number(normalized);
    return Number.isFinite(parsed) ? parsed : undefined;
  }

  private addYearsToDate(dateValue: string | undefined, years: number | undefined) {
    if (!dateValue || !years) return undefined;
    const date = new Date(dateValue);
    if (!Number.isFinite(date.valueOf())) return undefined;
    date.setFullYear(date.getFullYear() + years);
    return date.toISOString().slice(0, 10);
  }

  private isExcelFile(file: BulkImportFileWithPath) {
    const name = `${file.relativePath || file.originalname}`.toLowerCase();
    return /\.(xlsx|xls)$/i.test(name) ||
      file.mimetype.includes('spreadsheet') ||
      file.mimetype.includes('excel');
  }

  private isCertificateSourceFile(file: BulkImportFileWithPath) {
    if (this.isExcelFile(file)) return false;
    const name = `${file.relativePath || file.originalname}`.toLowerCase();
    return file.mimetype.startsWith('image/') ||
      file.mimetype === 'application/pdf' ||
      /\.(png|jpe?g|pdf)$/i.test(name);
  }

  private parseBulkStudentRows(file: BulkImportFileWithPath) {
    if (!file.buffer?.length) return [];

    const workbook = XLSX.read(file.buffer, { type: 'buffer', cellDates: true });
    const firstSheetName = workbook.SheetNames[0];
    if (!firstSheetName) return [];

    const sheet = workbook.Sheets[firstSheetName];
    const records = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
      defval: '',
      raw: false,
    });

    return records
      .map((record, index): BulkStudentRow | null => {
        const candidateFullName = this.readFlexibleCell(record, [
          'name',
          'fullName',
          'candidateName',
          'candidateFullName',
          'studentName',
          'hoTen',
          'hoVaTen',
          'tenHocVien',
          'tenSinhVien',
          'ten',
        ]);
        if (!candidateFullName) return null;

        const issueDate = this.normalizeOcrDate(
          this.readFlexibleCell(record, ['issueDate', 'testDate', 'ngayCap', 'ngayThi', 'date']),
        ) ?? undefined;
        const expiryDate = this.normalizeOcrDate(
          this.readFlexibleCell(record, ['expiryDate', 'validUntil', 'ngayHetHan', 'hanSuDung']),
        ) ?? undefined;

        return {
          rowNumber: index + 2,
          candidateFullName,
          email: this.readFlexibleCell(record, ['email', 'gmail', 'mail', 'studentEmail']),
          phone: this.readFlexibleCell(record, ['phone', 'sdt', 'soDienThoai', 'mobile']),
          candidateCode: this.readFlexibleCell(record, [
            'candidateCode',
            'studentCode',
            'candidateNo',
            'studentId',
            'maHocVien',
            'maSinhVien',
            'maThiSinh',
          ]),
          fileName: this.readFlexibleCell(record, [
            'file',
            'fileName',
            'certificateFile',
            'image',
            'anh',
            'tenFile',
          ]),
          certificateName: this.readFlexibleCell(record, [
            'certificateName',
            'certificateType',
            'programName',
            'tenChungChi',
            'loaiChungChi',
          ]),
          certificateCode: this.readFlexibleCell(record, [
            'certificateCode',
            'certCode',
            'serial',
            'maChungChi',
          ]),
          issueDate,
          expiryDate,
          score: this.readFlexibleCell(record, ['score', 'grade', 'result', 'diem', 'ketQua']),
        };
      })
      .filter((row): row is BulkStudentRow => Boolean(row));
  }

  private readFlexibleCell(record: Record<string, unknown>, aliases: string[]) {
    const normalizedAliases = new Set(aliases.map((alias) => this.normalizeImportKey(alias)));

    for (const [key, value] of Object.entries(record)) {
      if (!normalizedAliases.has(this.normalizeImportKey(key))) continue;
      const cleaned = this.cleanImportCell(value);
      if (cleaned) return cleaned;
    }

    return undefined;
  }

  private cleanImportCell(value: unknown) {
    if (value === null || value === undefined) return undefined;
    const cleaned = String(value).trim().replace(/\s+/g, ' ');
    return cleaned || undefined;
  }

  private normalizeImportKey(value: string) {
    return value
      .trim()
      .toLowerCase()
      .replace(/đ/g, 'd')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]/g, '');
  }

  private findBulkCertificateFile(
    row: BulkStudentRow,
    files: BulkImportFileWithPath[],
    usedFiles: Set<string>,
  ) {
    const availableFiles = files.filter((file) => !usedFiles.has(file.relativePath));
    if (!availableFiles.length) return null;

    if (row.fileName) {
      const wanted = this.normalizeFileMatchText(row.fileName);
      const exact = availableFiles.find((file) =>
        this.normalizeFileMatchText(file.relativePath).includes(wanted) ||
        this.normalizeFileMatchText(file.originalname).includes(wanted),
      );
      if (exact) return exact;
    }

    const nameKey = this.normalizeFileMatchText(row.candidateFullName);
    const nameMatch = availableFiles.find((file) =>
      this.normalizeFileMatchText(file.relativePath).includes(nameKey) ||
      this.normalizeFileMatchText(file.originalname).includes(nameKey),
    );
    if (nameMatch) return nameMatch;

    return availableFiles[0] ?? null;
  }

  private normalizeFileMatchText(value: string) {
    return value
      .trim()
      .toLowerCase()
      .replace(/đ/g, 'd')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/\.[a-z0-9]+$/i, '')
      .replace(/[^a-z0-9]/g, '');
  }

  private defaultCertificateName(certificateType: string) {
    const normalizedType = certificateType.trim().toUpperCase();
    if (normalizedType === 'HSK') return 'HSK Certificate';
    if (normalizedType === 'TOEIC') return 'TOEIC Certificate';
    return `${normalizedType || 'Generic'} Certificate`;
  }

  private describeCertificateType(certificateType: string, displayName: string) {
    const normalizedType = certificateType.trim().toUpperCase();

    if (normalizedType === 'HSK') {
      return 'Chinese proficiency certificate with level, candidate number and scores.';
    }

    if (normalizedType === 'TOEIC') {
      return 'TOEIC score report with listening, reading and total score.';
    }

    return `Custom OCR prompt template for ${displayName}.`;
  }

  private fileBaseName(fileName: string) {
    return basename(fileName || 'certificate').replace(/\.[^.]+$/, '');
  }

  private stringifyJson(value: Record<string, unknown>) {
    const cleaned = Object.fromEntries(
      Object.entries(value).filter(([, item]) => item !== undefined && item !== null && item !== ''),
    );
    return JSON.stringify(cleaned, null, 2);
  }

  private averageOcrConfidence(aiResult: AiOcrVerifyDataResponse) {
    if (aiResult.ocr_items.length === 0) return 0;
    const total = aiResult.ocr_items.reduce((sum, item) => sum + item.confidence, 0);
    return Math.max(0, Math.min(1, total / aiResult.ocr_items.length));
  }

  private buildMetadataUri(certificateId: string) {
    const apiBaseUrl = this.getPublicApiBaseUrl();
    return `${apiBaseUrl}/certificates/public/${encodeURIComponent(certificateId)}/metadata`;
  }

  private buildPublicVerifyUrl() {
    const frontendBaseUrl = (
      this.config.get<string>('CLOUDFLARE_FE_URL') ||
      this.config.get<string>('APP_BASE_URL') ||
      'http://localhost:3000'
    ).replace(/\/$/, '');

    return `${frontendBaseUrl}/verify`;
  }

  private getPublicApiBaseUrl() {
    const explicitBaseUrl =
      this.config.get<string>('PUBLIC_API_BASE_URL') ||
      this.config.get<string>('CLOUDFLARE_BE_URL');

    if (explicitBaseUrl) return explicitBaseUrl.replace(/\/$/, '');

    const sepayIpnUrl = this.config.get<string>('SEPAY_IPN_URL');
    if (sepayIpnUrl) {
      try {
        return new URL(sepayIpnUrl).origin;
      } catch {
        // Fall through to local API URL.
      }
    }

    const port = this.config.get<string>('PORT', '4000');
    return `http://localhost:${port}`;
  }

  private buildIssuerSignaturePayload(input: {
    certificateId: string;
    hashSha256: string;
    canonicalData: string;
    issuerWalletAddress: string;
    issuedAt: Date;
  }) {
    const solanaStatus = this.solana.getStatus();
    return {
      version: 1,
      type: 'CERTCHAIN_CERTIFICATE_ISSUANCE',
      certificateId: input.certificateId,
      hashSha256: input.hashSha256,
      canonicalData: input.canonicalData,
      issuerWalletAddress: input.issuerWalletAddress,
      programId: solanaStatus.programId,
      network: solanaStatus.network,
      issuedAt: input.issuedAt.toISOString(),
    };
  }

  private canonicalJson(value: Record<string, unknown>) {
    return JSON.stringify(
      Object.keys(value)
        .sort()
        .reduce<Record<string, unknown>>((acc, key) => {
          acc[key] = value[key];
          return acc;
        }, {}),
    );
  }

  private buildCandidateRef(cert: { candidateCode: string | null; id: string }) {
    return (cert.candidateCode || cert.id).slice(0, 64);
  }

  private toErrorMessage(error: unknown) {
    if (error instanceof Error) return error.message;
    return String(error);
  }

  private getUploadDir() {
    return this.config.get<string>('UPLOAD_DIR', 'uploads').replace(/^\/+|\/+$/g, '') || 'uploads';
  }

  private sanitizeFileName(fileName: string) {
    const name = basename(fileName || 'certificate-file');
    return name.replace(/[^a-zA-Z0-9._-]/g, '_');
  }

  private toUrlPath(filePath: string) {
    return filePath.split(/[\\/]+/).join('/');
  }

  private resolveStoredFilePath(fileUrl: string) {
    const relativePath = fileUrl.replace(/^\/+/, '');
    const absolutePath = resolve(process.cwd(), relativePath);
    const uploadRoot = resolve(process.cwd(), this.getUploadDir());

    if (!absolutePath.startsWith(uploadRoot)) {
      throw new BadRequestException('Invalid stored file path');
    }

    return absolutePath;
  }

  private async removeStoredFile(fileUrl: string) {
    try {
      await rm(this.resolveStoredFilePath(fileUrl), { force: true });
    } catch {
      // Missing old files should not block replacing the uploaded certificate.
    }
  }

  private async findCertInOrg(id: string, organizationId: string) {
    const cert = await this.prisma.certificate.findFirst({
      where: this.certIdentifierWhere(id, organizationId),
    });
    if (!cert) throw new NotFoundException('Certificate not found');
    return cert;
  }

  private certIdentifierWhere(id: string, organizationId: string) {
    return {
      organizationId,
      OR: [{ id }, { certificateId: id }],
    };
  }

  private async generateCertificateId(): Promise<string> {
    const year = new Date().getFullYear();
    const prefix = `CC-${year}-`;
    const sequenceFloor = Number(process.env.CERTIFICATE_ID_SEQUENCE_FLOOR ?? '1000');
    const existingIds = await this.prisma.certificate.findMany({
      where: {
        certificateId: { startsWith: prefix },
      },
      select: { certificateId: true },
    });
    const maxSeq = existingIds.reduce((max, cert) => {
      const suffix = Number(cert.certificateId.slice(prefix.length));
      return Number.isFinite(suffix) ? Math.max(max, suffix) : max;
    }, Number.isFinite(sequenceFloor) ? sequenceFloor : 0);
    const seq = String(maxSeq + 1).padStart(4, '0');
    return `CC-${year}-${seq}`;
  }

  private isCertificateIdUniqueError(error: unknown) {
    if (!error || typeof error !== 'object' || !('code' in error)) {
      return false;
    }

    const maybePrismaError = error as { code?: string; meta?: { target?: string[] | string } };
    if (maybePrismaError.code !== 'P2002') {
      return false;
    }

    const target = maybePrismaError.meta?.target;
    return Array.isArray(target)
      ? target.includes('certificateId')
      : target === 'certificateId';
  }
}
