import { ApiProperty } from '@nestjs/swagger';
import { IsString, MinLength } from 'class-validator';

export class RejectCertificateDto {
  @ApiProperty({ example: 'Candidate name does not match the uploaded certificate file.' })
  @IsString()
  @MinLength(1)
  reason!: string;
}
