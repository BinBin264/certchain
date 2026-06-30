import { Body, Controller, Get, Param, Post, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { VerifyHashDto } from './dto/verify-hash.dto';
import { VerifyService } from './verify.service';

const verifyValidResponseExample = {
  isValid: true,
  checkedAt: '2026-04-21T09:00:00.000Z',
  certificate: {
    id: 'CC-2026-0012',
    candidateName: 'Nguyen Van A',
    issuerName: 'CertChain Academy',
    programName: 'Blockchain Fundamentals Certificate',
    issuedAt: '2026-04-21T00:00:00.000Z',
    status: 'ISSUED',
    hash: '9e20f6f8fdd44e1e4f412d3179a1d8c4e6ed44f13cd1b8f68a096f353fcb115e',
  },
};

const verifyInvalidResponseExample = {
  isValid: false,
  checkedAt: '2026-04-21T09:00:00.000Z',
  reason: 'Certificate not found',
};

// Không có @UseGuards — tất cả routes đều PUBLIC
@ApiTags('verify')
@Controller('verify')
export class VerifyController {
  constructor(private verifyService: VerifyService) {}

  @Get(':certificateId')
  @ApiOkResponse({
    description: 'Verify public certificate by certificate id.',
    examples: {
      valid: { summary: 'Valid certificate', value: verifyValidResponseExample },
      invalid: { summary: 'Invalid certificate', value: verifyInvalidResponseExample },
    },
  })
  verifyById(@Param('certificateId') certificateId: string) {
    return this.verifyService.verifyById(certificateId);
  }

  @Post('hash')
  @ApiOkResponse({
    description: 'Verify public certificate by SHA-256 hash.',
    examples: {
      valid: { summary: 'Valid hash', value: verifyValidResponseExample },
      invalid: {
        summary: 'Hash not found',
        value: {
          ...verifyInvalidResponseExample,
          reason: 'No certificate found matching this hash',
        },
      },
    },
  })
  verifyByHash(@Body() dto: VerifyHashDto) {
    return this.verifyService.verifyByHash(dto.hash);
  }

  @Post('upload')
  @UseInterceptors(FileInterceptor('file'))
  @ApiOkResponse({
    description: 'Verify public certificate by uploaded file hash.',
    examples: {
      valid: { summary: 'Valid file', value: verifyValidResponseExample },
      invalid: {
        summary: 'File hash not found',
        value: {
          ...verifyInvalidResponseExample,
          reason: 'No certificate found matching this file hash',
        },
      },
    },
  })
  verifyByFile(@UploadedFile() file: any) {
    return this.verifyService.verifyByFile(file);
  }
}
