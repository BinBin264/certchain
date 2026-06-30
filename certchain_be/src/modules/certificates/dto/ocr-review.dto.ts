import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsDateString, IsOptional, IsString } from 'class-validator';

export class OcrReviewDto {
  @ApiProperty({ example: 'Nguyen Van A' })
  @IsString()
  candidateFullName!: string;

  @ApiPropertyOptional({ example: 'HV-2026-0012' })
  @IsOptional()
  @IsString()
  candidateCode?: string;

  @ApiProperty({ example: 'Blockchain Fundamentals Certificate' })
  @IsString()
  certificateName!: string;

  @ApiProperty({ example: 'BCF-2026' })
  @IsString()
  certificateCode!: string;

  @ApiProperty({ example: 'CertChain Academy' })
  @IsString()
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

  @ApiPropertyOptional({ example: 'OCR fields reviewed and corrected by staff.' })
  @IsOptional()
  @IsString()
  notes?: string;

  @ApiPropertyOptional({ example: 'full OCR text reviewed by issuer staff' })
  @IsOptional()
  @IsString()
  reviewedText?: string;

  @ApiPropertyOptional({ example: 'certificate of completion\\nnguyen van a' })
  @IsOptional()
  @IsString()
  canonicalString?: string;

  @ApiPropertyOptional({ example: '9e20f6f8fdd44e1e4f412d3179a1d8c4e6ed44f13cd1b8f68a096f353fcb115e' })
  @IsOptional()
  @IsString()
  hashSha256?: string;
}
