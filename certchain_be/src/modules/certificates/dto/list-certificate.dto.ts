import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsOptional, IsString } from 'class-validator';
import { CertificateStatus, TxStatus } from 'src/generated/prisma/enums';

export class ListCertificateDto {
  @ApiPropertyOptional({ example: 'CERT-2026-0012' })
  @IsOptional()
  @IsString()
  search?: string;

  @ApiPropertyOptional({ enum: CertificateStatus, example: CertificateStatus.PENDING_APPROVAL })
  @IsOptional()
  @IsEnum(CertificateStatus)
  status?: CertificateStatus;

  @ApiPropertyOptional({ enum: TxStatus, example: TxStatus.NOT_SUBMITTED })
  @IsOptional()
  @IsEnum(TxStatus)
  blockchainStatus?: TxStatus;
}
