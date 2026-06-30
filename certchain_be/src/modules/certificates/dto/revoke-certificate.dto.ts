import { ApiProperty } from '@nestjs/swagger';
import { IsString, MinLength } from 'class-validator';

export class RevokeCertificateDto {
  @ApiProperty({ example: 'Certificate was issued with incorrect candidate information.' })
  @IsString()
  @MinLength(1)
  reason!: string;
}
