import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsDateString, IsOptional, IsString, MinLength } from 'class-validator';

export class CreateCertificateDto {
  @ApiProperty({ example: 'Nguyen Van A' })
  @IsString()
  @MinLength(1)
  candidateFullName!: string;

  @ApiPropertyOptional({ example: 'HV-2026-0012' })
  @IsOptional()
  @IsString()
  candidateCode?: string;

  @ApiProperty({ example: 'Blockchain Fundamentals Certificate' })
  @IsString()
  @MinLength(1)
  certificateName!: string;

  @ApiProperty({ example: 'BCF-2026' })
  @IsString()
  @MinLength(1)
  certificateCode!: string;

  @ApiProperty({ example: 'CertChain Academy' })
  @IsString()
  @MinLength(1)
  issuerName!: string;

  @ApiProperty({ example: '2026-04-21' })
  @IsDateString()
  issueDate!: string;

  @ApiPropertyOptional({ example: '2029-04-21' })
  @IsOptional()
  @IsDateString()
  expiryDate?: string;

  @ApiPropertyOptional({ example: 'Excellent' })
  @IsOptional()
  @IsString()
  score?: string;

  @ApiPropertyOptional({ example: 'Certificate created from issuer dashboard.' })
  @IsOptional()
  @IsString()
  notes?: string;
}
