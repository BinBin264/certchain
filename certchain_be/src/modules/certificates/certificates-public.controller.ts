import { Controller, Get, Param } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { CertificatesService } from './certificates.service';

@ApiTags('certificates')
@Controller('certificates/public')
export class CertificatesPublicController {
  constructor(private certificatesService: CertificatesService) {}

  @Get(':certificateId/metadata')
  @ApiOkResponse({ description: 'Public off-chain metadata referenced by the on-chain record.' })
  getPublicMetadata(@Param('certificateId') certificateId: string) {
    return this.certificatesService.findPublicMetadata(certificateId);
  }
}
