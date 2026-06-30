import * as crypto from 'crypto';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import sharp = require('sharp');
import { AiOcrService } from 'src/infrastructures/ai/ai-ocr.service';
import { AiOcrFileInput, AiOcrVerifyDataResponse } from 'src/infrastructures/ai/ai-ocr.types';
import { SolanaAnchorService } from 'src/infrastructures/solana/solana-anchor.service';
import { PrismaService } from 'src/infrastructures/prisma/prisma.service';

@Injectable()
export class VerifyService {
  constructor(
    private prisma: PrismaService,
    private solana: SolanaAnchorService,
    private aiOcr: AiOcrService,
    private config: ConfigService,
  ) {}

  // ─── Verify by Certificate ID ─────────────────────────────────────────────

  async verifyById(certificateId: string) {
    return this.invalidResult(
      'Public verification requires uploading the certificate image/PDF with a valid CertChain QR',
    );
  }

  // ─── Verify by Hash ───────────────────────────────────────────────────────

  async verifyByHash(hash: string) {
    return this.invalidResult(
      'Public verification requires uploading the certificate image/PDF with a valid CertChain QR',
    );
  }

  // ─── Verify by File Upload ────────────────────────────────────────────────
  // OCR the uploaded image/PDF, hash normalized OCR text, compare with chain hash.

  async verifyByFile(file: AiOcrFileInput) {
    const initialAiResult = await this.aiOcr.verifyData(file);
    const qrCheck = this.parseAndValidateQrPayload(initialAiResult.qr_payload);

    if (!qrCheck.isValid || !qrCheck.payload) {
      return {
        ...this.invalidResult(qrCheck.reason ?? 'CertChain QR signature is missing'),
        ai: this.aiSummary(initialAiResult),
        qr: this.qrSummary(qrCheck),
      };
    }

    const publicVerifyTokenHash = this.hashToken(qrCheck.payload.publicVerifyToken);
    const expectedHash = qrCheck.payload.hash;

    const record = await this.prisma.certificateBlockchainRecord.findFirst({
      where: {
        hashSha256: expectedHash,
        publicVerifyTokenHash,
        certificate: { certificateId: qrCheck.payload.certificateId },
      },
      include: {
        certificate: {
          include: {
            files: {
              orderBy: { uploadedAt: 'desc' },
              take: 1,
            },
          },
        },
      },
    });

    if (!record) {
      return {
        ...this.invalidResult('No issued certificate found matching this CertChain QR'),
        ai: this.aiSummary(initialAiResult),
        qr: this.qrSummary(qrCheck),
      };
    }

    if (record.publicVerifyTokenStatus === 'REVOKED') {
      return {
        ...this.invalidResult('CertChain QR token has been revoked', record.certificate),
        ai: this.aiSummary(initialAiResult),
        qr: this.qrSummary(qrCheck),
      };
    }

    if (
      record.issuerWalletAddress !== qrCheck.payload.issuerWallet ||
      record.issuerSignature !== qrCheck.payload.issuerSignature
    ) {
      return {
        ...this.invalidResult('CertChain QR issuer signature does not match issued record', record.certificate),
        ai: this.aiSummary(initialAiResult),
        qr: this.qrSummary(qrCheck),
      };
    }

    const certificateType = this.getCertificateTypeFromNotes(record.certificate.notes);
    const promptTemplate = await this.getActivePromptTemplate(certificateType);
    const hashComparableFile = await this.buildHashComparableFile(
      file,
      record.certificate.files?.[0]?.fileUrl,
    );
    const promptedAiResult =
      certificateType || promptTemplate
        ? await this.aiOcr.verifyData({
            ...hashComparableFile,
            certificateType,
            promptTemplate,
          })
        : (
          hashComparableFile === file
            ? initialAiResult
            : await this.aiOcr.verifyData(hashComparableFile)
        );
    const aiResult =
      promptedAiResult.hash === expectedHash || initialAiResult.hash !== expectedHash
        ? promptedAiResult
        : initialAiResult;

    if (aiResult.hash !== expectedHash) {
      return {
        ...this.invalidResult('OCR text hash does not match CertChain QR hash', record.certificate),
        ai: this.aiSummary(aiResult, {
          certificateType,
          prompted: promptedAiResult !== initialAiResult,
          fallbackHashMatched: initialAiResult.hash === expectedHash,
        }),
        qr: this.qrSummary(qrCheck),
      };
    }

    const result = await this.verifyOnChain(
      record.certificate,
      expectedHash,
      record.issuerWalletAddress,
      record,
      true,
    );

    return {
      ...result,
      ai: this.aiSummary(aiResult, {
        certificateType,
        prompted: promptedAiResult !== initialAiResult,
        fallbackHashMatched: aiResult === initialAiResult && promptedAiResult !== initialAiResult,
      }),
      qr: this.qrSummary(qrCheck),
    };
  }

  // ─── Helpers ──────────────────────────────────────────────────────────────

  private async verifyOnChain(
    cert: any,
    expectedHash?: string,
    issuerWalletAddress?: string | null,
    blockchainRecord?: any,
    includePublicProof = false,
  ) {
    const chainRecord = await this.solana.fetchCertificateRecord(
      cert.certificateId,
      issuerWalletAddress,
    );

    if (!chainRecord) {
      return this.invalidResult('On-chain certificate record not found', cert);
    }

    const databaseHash = expectedHash ?? cert.blockchainRecord?.hashSha256;
    if (databaseHash && chainRecord.certificateHash !== databaseHash) {
      return this.invalidResult('On-chain hash does not match database hash', cert);
    }

    if (chainRecord.revoked) {
      return this.invalidResult('Certificate has been revoked on-chain', cert);
    }

    const signatureCheck = this.verifyIssuerSignature(
      blockchainRecord ?? cert.blockchainRecord,
      cert.certificateId,
      databaseHash ?? chainRecord.certificateHash,
      issuerWalletAddress ?? null,
    );
    if (!signatureCheck.isPresent) {
      return this.invalidResult('Issuer signature is missing', cert);
    }

    if (!signatureCheck.isValid) {
      return this.invalidResult('Issuer signature is invalid', cert);
    }

    return this.validResult(
      cert,
      chainRecord.certificateHash,
      blockchainRecord ?? cert.blockchainRecord,
      true,
      includePublicProof,
    );
  }

  private validResult(
    cert: any,
    hash?: string,
    blockchainRecord?: any,
    signatureVerified = false,
    includePublicProof = false,
  ) {
    return {
      isValid: true,
      checkedAt: new Date().toISOString(),
      certificate: {
        id: cert.certificateId,
        candidateName: cert.candidateFullName,
        issuerName: cert.issuerName,
        programName: cert.certificateName,
        issuedAt: cert.issueDate,
        status: cert.status,
        hash: hash ?? '',
        issuerWalletAddress: includePublicProof
          ? (blockchainRecord?.issuerWalletAddress ?? null)
          : null,
        issuerSignature: includePublicProof
          ? (blockchainRecord?.issuerSignature ?? null)
          : null,
        signatureAlgorithm: includePublicProof
          ? (blockchainRecord?.signatureAlgorithm ?? null)
          : null,
        signatureVerified,
      },
    };
  }

  private invalidResult(reason: string, cert?: any) {
    return {
      isValid: false,
      checkedAt: new Date().toISOString(),
      reason,
      ...(cert && {
        certificate: {
          id: cert.certificateId,
          candidateName: cert.candidateFullName,
          issuerName: cert.issuerName,
          programName: cert.certificateName,
          issuedAt: cert.issueDate,
          status: cert.status,
          hash: '',
          issuerWalletAddress: null,
          issuerSignature: null,
          signatureAlgorithm: null,
          signatureVerified: false,
        },
      }),
    };
  }

  private verifyIssuerSignature(
    blockchainRecord: any,
    certificateId: string,
    expectedHash: string,
    issuerWalletAddress?: string | null,
  ) {
    if (
      !blockchainRecord?.signaturePayload ||
      !blockchainRecord?.issuerSignature ||
      !blockchainRecord?.issuerWalletAddress
    ) {
      return { isPresent: false, isValid: false };
    }

    const payload = blockchainRecord.signaturePayload as Record<string, unknown>;
    const payloadMatchesRecord =
      payload.certificateId === certificateId &&
      payload.hashSha256 === expectedHash &&
      payload.issuerWalletAddress === (issuerWalletAddress ?? blockchainRecord.issuerWalletAddress);

    if (!payloadMatchesRecord) {
      return { isPresent: true, isValid: false };
    }

    const message = this.canonicalJson(blockchainRecord.signaturePayload);
    return {
      isPresent: true,
      isValid: this.solana.verifyMessageSignature(
        message,
        blockchainRecord.issuerSignature,
        blockchainRecord.issuerWalletAddress,
      ),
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

  private aiSummary(
    aiResult: AiOcrVerifyDataResponse,
    metadata?: {
      certificateType?: string;
      prompted?: boolean;
      fallbackHashMatched?: boolean;
    },
  ) {
    return {
      fileType: aiResult.file_type,
      hash: aiResult.hash,
      canonicalString: aiResult.canonical_string,
      normalizedText: aiResult.normalized_text,
      ocrText: aiResult.ocr_text,
      itemCount: aiResult.ocr_items.length,
      certificateType: aiResult.certificate_type ?? metadata?.certificateType ?? null,
      structuredData: aiResult.structured_data ?? null,
      structuredFields: aiResult.structured_fields ?? null,
      structuredFieldsSource: aiResult.structured_fields_source ?? null,
      structuredFieldsError: aiResult.structured_fields_error ?? null,
      prompted: metadata?.prompted ?? Boolean(aiResult.certificate_type),
      fallbackHashMatched: metadata?.fallbackHashMatched ?? false,
    };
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
- Return structured_data.listening_abilities as an array of {"ability": string, "percent_correct": number or null}.
- Return structured_data.reading_abilities as an array of {"ability": string, "percent_correct": number or null}.
- Extract the lower ABILITIES MEASURED tables when visible.`;
    }
    return template.promptText;
  }

  private parseAndValidateQrPayload(rawPayload?: string | null): {
    isValid: boolean;
    reason?: string;
    rawPayload?: string | null;
    payload?: {
      certificateId: string;
      hash: string;
      issuerWallet: string;
      issuerSignature: string;
      publicVerifyToken: string;
      signatureAlgorithm?: string;
    };
  } {
    if (!rawPayload) {
      return { isValid: false, reason: 'CertChain QR signature is missing', rawPayload };
    }

    try {
      const parsed = JSON.parse(rawPayload) as Record<string, unknown>;
      const type = parsed.type;
      const certificateId = parsed.certificateId;
      const hash = parsed.hash;
      const issuerWallet = parsed.issuerWallet;
      const issuerSignature = parsed.issuerSignature;
      const publicVerifyToken = parsed.publicVerifyToken;
      const signatureAlgorithm = parsed.signatureAlgorithm;

      if (type !== 'CERTCHAIN_VERIFY') {
        return { isValid: false, reason: 'QR is not a CertChain verification QR', rawPayload };
      }

      if (
        typeof certificateId !== 'string' ||
        typeof hash !== 'string' ||
        typeof issuerWallet !== 'string' ||
        typeof issuerSignature !== 'string' ||
        typeof publicVerifyToken !== 'string'
      ) {
        return { isValid: false, reason: 'CertChain QR payload is incomplete', rawPayload };
      }

      if (!/^[a-f0-9]{64}$/i.test(hash)) {
        return { isValid: false, reason: 'CertChain QR hash is invalid', rawPayload };
      }

      return {
        isValid: true,
        rawPayload,
        payload: {
          certificateId,
          hash: hash.toLowerCase(),
          issuerWallet,
          issuerSignature,
          publicVerifyToken,
          signatureAlgorithm:
            typeof signatureAlgorithm === 'string' ? signatureAlgorithm : undefined,
        },
      };
    } catch {
      return { isValid: false, reason: 'CertChain QR payload is not valid JSON', rawPayload };
    }
  }

  private qrSummary(
    qrCheck: ReturnType<VerifyService['parseAndValidateQrPayload']>,
  ) {
    return {
      detected: Boolean(qrCheck.rawPayload),
      validPayload: qrCheck.isValid,
      reason: qrCheck.reason,
      certificateId: qrCheck.payload?.certificateId,
      hash: qrCheck.payload?.hash,
      issuerWallet: qrCheck.payload?.issuerWallet,
      signatureAlgorithm: qrCheck.payload?.signatureAlgorithm,
    };
  }

  private hashToken(token: string) {
    return crypto.createHash('sha256').update(token).digest('hex');
  }

  private async buildHashComparableFile(file: AiOcrFileInput, sourceFileUrl?: string | null) {
    if (!sourceFileUrl || !file.buffer?.length || !file.mimetype?.startsWith('image/')) {
      return file;
    }

    try {
      const sharpFactory: any = sharp;
      const sourcePath = this.resolveStoredFilePath(sourceFileUrl);
      const sourceMetadata = await sharpFactory(sourcePath).metadata();
      const uploadedImage = sharpFactory(file.buffer, { failOn: 'none' });
      const uploadedMetadata = await uploadedImage.metadata();

      if (
        !sourceMetadata.width ||
        !sourceMetadata.height ||
        !uploadedMetadata.width ||
        !uploadedMetadata.height
      ) {
        return file;
      }

      if (
        uploadedMetadata.width < sourceMetadata.width ||
        uploadedMetadata.height < sourceMetadata.height
      ) {
        return file;
      }

      if (
        uploadedMetadata.width === sourceMetadata.width &&
        uploadedMetadata.height === sourceMetadata.height
      ) {
        return file;
      }

      const croppedBuffer = await uploadedImage
        .extract({
          left: 0,
          top: 0,
          width: sourceMetadata.width,
          height: sourceMetadata.height,
        })
        .png()
        .toBuffer();

      return {
        ...file,
        buffer: croppedBuffer,
        originalname: this.replaceExtension(file.originalname || 'certificate', '.png'),
        mimetype: 'image/png',
      };
    } catch {
      return file;
    }
  }

  private replaceExtension(fileName: string, extension: string) {
    return fileName.replace(/\.[a-z0-9]+$/i, '') + extension;
  }

  private getUploadDir() {
    return this.config.get<string>('UPLOAD_DIR', 'uploads').replace(/^\/+|\/+$/g, '') || 'uploads';
  }

  private resolveStoredFilePath(fileUrl: string) {
    const relativePath = fileUrl.replace(/^\/+/, '');
    return require('path').resolve(process.cwd(), relativePath.startsWith(this.getUploadDir()) ? relativePath : `${this.getUploadDir()}/${relativePath}`);
  }
}
