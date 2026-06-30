import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UploadedFile,
  UploadedFiles,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiForbiddenResponse,
  ApiOkResponse,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { FileInterceptor, FilesInterceptor } from '@nestjs/platform-express';
import { CurrentUser } from 'src/common/decorators/current-user.decorator';
import { Roles } from 'src/common/decorators/roles.decorator';
import { JwtAuthGuard } from 'src/common/guards/jwt-auth.guard';
import { RolesGuard } from 'src/common/guards/roles.guard';
import { UserRole } from 'src/generated/prisma/enums';
import {
  forbiddenResponseExample,
  unauthorizedResponseExample,
} from 'src/swagger/error-response.examples';
import { CertificatesService } from './certificates.service';
import { CreateCertificateDto } from './dto/create-certificate.dto';
import { ListCertificateDto } from './dto/list-certificate.dto';
import { OcrReviewDto } from './dto/ocr-review.dto';
import { RejectCertificateDto } from './dto/reject-certificate.dto';
import { RevokeCertificateDto } from './dto/revoke-certificate.dto';

const certificateListItemExample = {
  id: 'CC-2026-0012',
  dbId: 'clw9x2k3f0002v8o8n7m6p5q4',
  candidateName: 'Nguyen Van A',
  certificateName: 'Blockchain Fundamentals Certificate',
  issuer: 'CertChain Academy',
  status: 'PENDING_APPROVAL',
  blockchainStatus: 'NOT_SUBMITTED',
  issueDate: '2026-04-21T00:00:00.000Z',
};

const certificateDetailExample = {
  id: 'CC-2026-0012',
  dbId: 'clw9x2k3f0002v8o8n7m6p5q4',
  status: 'PENDING_APPROVAL',
  certificateName: 'Blockchain Fundamentals Certificate',
  certificateCode: 'BCF-2026',
  candidateFullName: 'Nguyen Van A',
  candidateId: 'HV-2026-0012',
  issuerOrganization: 'CertChain Academy',
  issueDate: '2026-04-21T00:00:00.000Z',
  expiryDate: '2029-04-21T00:00:00.000Z',
  scoreOrGrade: 'Excellent',
  notes: 'Certificate created from issuer dashboard.',
  file: {
    kind: 'pdf',
    filename: 'nguyen-van-a-blockchain-fundamentals.pdf',
    fileType: 'application/pdf',
    sizeBytes: 245760,
    uploadedAt: '2026-04-21T07:40:00.000Z',
    uploadedBy: 'Tran Thi B',
  },
  ocr: {
    status: 'SUCCESS',
    confidence: 0.93,
    extractedData: {
      candidateFullName: { value: 'Nguyen Van A', confidence: 0.95 },
      certificateName: { value: 'Blockchain Fundamentals Certificate', confidence: 0.97 },
    },
    reviewedData: {
      candidateFullName: 'Nguyen Van A',
      certificateName: 'Blockchain Fundamentals Certificate',
      issueDate: '2026-04-21',
    },
    reviewedBy: 'Tran Thi B',
    reviewedAt: '2026-04-21T08:10:00.000Z',
  },
  blockchain: {
    network: 'Solana Devnet',
    issuerWallet: 'MOCK_WALLET_ADDRESS',
    txStatus: 'NOT_SUBMITTED',
    txSignature: null,
    canonicalData: null,
    hashSha256: null,
    submittedAt: null,
    confirmedAt: null,
  },
  metadata: {
    createdBy: 'Tran Thi B',
    createdAt: '2026-04-21T07:30:00.000Z',
    lastUpdated: '2026-04-21T08:15:00.000Z',
    approvedBy: null,
    approvedAt: null,
    rejectedBy: null,
    rejectionReason: null,
    revokedBy: null,
    revokedAt: null,
    revocationReason: null,
  },
};

const certificateRecordExample = {
  id: 'clw9x2k3f0002v8o8n7m6p5q4',
  organizationId: 'org_certchain_academy',
  certificateId: 'CC-2026-0012',
  candidateFullName: 'Nguyen Van A',
  candidateCode: 'HV-2026-0012',
  certificateName: 'Blockchain Fundamentals Certificate',
  certificateCode: 'BCF-2026',
  issuerName: 'CertChain Academy',
  issueDate: '2026-04-21T00:00:00.000Z',
  expiryDate: '2029-04-21T00:00:00.000Z',
  score: 'Excellent',
  notes: 'Certificate created from issuer dashboard.',
  status: 'DRAFT',
  createdById: 'clw9x2k3f0001v8o8a9c4d5e6',
  createdAt: '2026-04-21T07:30:00.000Z',
  updatedAt: '2026-04-21T07:30:00.000Z',
};

const uploadResponseExample = {
  id: 'clw9x2k3f0003v8o8u4t3s2r1',
  certificateId: 'clw9x2k3f0002v8o8n7m6p5q4',
  fileName: 'nguyen-van-a-blockchain-fundamentals.pdf',
  fileUrl: '/uploads/clw9x2k3f0002v8o8n7m6p5q4/nguyen-van-a-blockchain-fundamentals.pdf',
  fileType: 'application/pdf',
  fileSize: 245760,
  uploadedById: 'clw9x2k3f0001v8o8a9c4d5e6',
  uploadedAt: '2026-04-21T07:40:00.000Z',
};

const ocrResponseExample = {
  id: 'clw9x2k3f0004v8o8o1c2r3x4',
  certificateId: 'clw9x2k3f0002v8o8n7m6p5q4',
  rawText: null,
  extractedJson: {
    candidateFullName: { value: 'Nguyen Van A', confidence: 0.95 },
    certificateName: { value: 'Blockchain Fundamentals Certificate', confidence: 0.97 },
  },
  confidenceScore: 0.93,
  reviewedDataJson: null,
  reviewedById: null,
  reviewedAt: null,
  ocrStatus: 'SUCCESS',
  createdAt: '2026-04-21T07:50:00.000Z',
  updatedAt: '2026-04-21T07:50:00.000Z',
};

const ocrPreviewResponseExample = {
  rawText: 'CERTIFICATE OF COMPLETION\nThis certifies that\nNguyen Van A\nCertificate ID: CERT-2026-0001\nIssued on: 2026-05-19\nIssuer: ABC University',
  normalizedText: 'certificate of completion\nthis certifies that\nnguyen van a\ncertificate id: cert-2026-0001\nissued on: 2026-05-19\nissuer: abc university',
  canonicalString: 'certificate of completion\nthis certifies that\nnguyen van a\ncertificate id: cert-2026-0001\nissued on: 2026-05-19\nissuer: abc university',
  hash: '9e20f6f8fdd44e1e4f412d3179a1d8c4e6ed44f13cd1b8f68a096f353fcb115e',
  confidenceScore: 0.93,
  suggestedFields: {
    candidateFullName: { value: 'Nguyen Van A', confidence: 0.82, source: 'line_after_label' },
    certificateName: { value: 'Certificate of Completion', confidence: 0.78, source: 'keyword_line' },
    certificateCode: { value: 'CERT-2026-0001', confidence: 0.9, source: 'label' },
    issuerName: { value: 'ABC University', confidence: 0.88, source: 'label' },
    issueDate: { value: '2026-05-19', confidence: 0.9, source: 'label' },
  },
};

const finalizeResponseExample = {
  hashSha256: '9e20f6f8fdd44e1e4f412d3179a1d8c4e6ed44f13cd1b8f68a096f353fcb115e',
  txSignature: '5m3Wv9B2xq7HvN8zP1',
  canonicalData:
    'candidate_name=nguyen van a|issued_at=2026-04-21|issuer_name=certchain academy|program_name=blockchain fundamentals certificate',
};

const revokeResponseExample = {
  message: 'Certificate revoked successfully',
};

@ApiTags('certificates')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ description: 'Missing, invalid, or expired access token.', example: unauthorizedResponseExample })
@Controller('certificates')
@UseGuards(JwtAuthGuard, RolesGuard)
export class CertificatesController {
  constructor(private certificatesService: CertificatesService) {}

  @Get()
  @ApiOkResponse({
    description: 'List certificates in the current issuer organization.',
    example: [certificateListItemExample],
  })
  findAll(@Query() query: ListCertificateDto, @CurrentUser() user: any) {
    return this.certificatesService.findAll(user.organizationId, query);
  }

  @Get('types')
  @ApiOkResponse({ description: 'Active certificate types available for OCR import.' })
  getAvailableCertificateTypes() {
    return this.certificatesService.getAvailableCertificateTypes();
  }

  @Get(':id')
  @ApiOkResponse({ description: 'Certificate detail.', example: certificateDetailExample })
  findOne(@Param('id') id: string, @CurrentUser() user: any) {
    return this.certificatesService.findOne(id, user.organizationId);
  }

  @Post()
  @ApiOkResponse({ description: 'Created certificate draft.', example: certificateRecordExample })
  create(@Body() dto: CreateCertificateDto, @CurrentUser() user: any) {
    return this.certificatesService.create(dto, user.organizationId, user.id);
  }

  @Post('ocr-preview')
  @UseInterceptors(FileInterceptor('file'))
  @ApiOkResponse({ description: 'OCR preview with suggested certificate fields.', example: ocrPreviewResponseExample })
  previewOcr(
    @UploadedFile() file: any,
    @Body('certificateType') certificateType: string | undefined,
    @CurrentUser() user: any,
  ) {
    return this.certificatesService.previewOcr(file, certificateType, user.organizationId);
  }

  @Post('bulk-import')
  @UseInterceptors(FilesInterceptor('files', 300))
  @ApiOkResponse({ description: 'Bulk imported certificate folder.' })
  bulkImport(
    @UploadedFiles() files: any[],
    @Body('certificateType') certificateType: string | undefined,
    @Body('relativePaths') relativePaths: string[] | string | undefined,
    @CurrentUser() user: any,
  ) {
    return this.certificatesService.bulkImport(
      files,
      { certificateType, relativePaths },
      user.id,
      user.organizationId,
    );
  }

  @Post(':id/upload')
  @UseInterceptors(FileInterceptor('file'))
  @ApiOkResponse({ description: 'Uploaded certificate file.', example: uploadResponseExample })
  uploadFile(
    @Param('id') id: string,
    @UploadedFile() file: any,
    @CurrentUser() user: any,
  ) {
    return this.certificatesService.uploadFile(id, file, user.id, user.organizationId);
  }

  @Post(':id/ocr')
  @ApiOkResponse({ description: 'OCR result generated for certificate.', example: ocrResponseExample })
  runOcr(@Param('id') id: string, @CurrentUser() user: any) {
    return this.certificatesService.runOcr(id, user.organizationId);
  }

  @Patch(':id/ocr-review')
  @ApiOkResponse({ description: 'Saved reviewed OCR data.', example: ocrResponseExample })
  saveOcrReview(
    @Param('id') id: string,
    @Body() dto: OcrReviewDto,
    @CurrentUser() user: any,
  ) {
    return this.certificatesService.saveOcrReview(id, dto, user.id, user.organizationId);
  }

  @Post(':id/submit')
  @ApiOkResponse({ description: 'Submitted certificate for approval.', example: certificateRecordExample })
  submitForApproval(@Param('id') id: string, @CurrentUser() user: any) {
    return this.certificatesService.submitForApproval(id, user.id, user.organizationId);
  }

  @Delete(':id')
  @ApiOkResponse({ description: 'Deleted a non-issued certificate.' })
  remove(@Param('id') id: string, @CurrentUser() user: any) {
    return this.certificatesService.remove(id, user.organizationId);
  }

  @Post(':id/approve')
  @Roles(UserRole.ISSUER_MANAGER)
  @ApiForbiddenResponse({ description: 'Authenticated user does not have ISSUER_MANAGER role.', example: forbiddenResponseExample })
  @ApiOkResponse({ description: 'Approved certificate.', example: certificateRecordExample })
  approve(@Param('id') id: string, @CurrentUser() user: any) {
    return this.certificatesService.approve(id, user.id, user.organizationId);
  }

  @Post(':id/reject')
  @Roles(UserRole.ISSUER_MANAGER)
  @ApiForbiddenResponse({ description: 'Authenticated user does not have ISSUER_MANAGER role.', example: forbiddenResponseExample })
  @ApiOkResponse({ description: 'Rejected certificate.', example: certificateRecordExample })
  reject(
    @Param('id') id: string,
    @Body() dto: RejectCertificateDto,
    @CurrentUser() user: any,
  ) {
    return this.certificatesService.reject(id, dto, user.id, user.organizationId);
  }

  @Post(':id/finalize')
  @Roles(UserRole.ISSUER_MANAGER)
  @ApiForbiddenResponse({ description: 'Authenticated user does not have ISSUER_MANAGER role.', example: forbiddenResponseExample })
  @ApiOkResponse({ description: 'Finalized certificate on blockchain.', example: finalizeResponseExample })
  finalize(@Param('id') id: string, @CurrentUser() user: any) {
    return this.certificatesService.finalize(id, user.id, user.organizationId);
  }

  @Post(':id/public-verify-token/regenerate')
  @Roles(UserRole.ISSUER_MANAGER)
  @ApiForbiddenResponse({ description: 'Authenticated user does not have ISSUER_MANAGER role.', example: forbiddenResponseExample })
  @ApiOkResponse({ description: 'Regenerated public verification QR token.' })
  regeneratePublicVerifyToken(@Param('id') id: string, @CurrentUser() user: any) {
    return this.certificatesService.regeneratePublicVerifyToken(id, user.organizationId);
  }

  @Post(':id/revoke')
  @Roles(UserRole.ISSUER_MANAGER)
  @ApiForbiddenResponse({ description: 'Authenticated user does not have ISSUER_MANAGER role.', example: forbiddenResponseExample })
  @ApiOkResponse({ description: 'Revoked issued certificate.', example: revokeResponseExample })
  revoke(
    @Param('id') id: string,
    @Body() dto: RevokeCertificateDto,
    @CurrentUser() user: any,
  ) {
    return this.certificatesService.revoke(id, dto, user.id, user.organizationId);
  }
}
