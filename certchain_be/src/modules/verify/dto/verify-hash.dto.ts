import { ApiProperty } from '@nestjs/swagger';
import { IsString, MinLength } from 'class-validator';

export class VerifyHashDto {
  @ApiProperty({
    example: '9e20f6f8fdd44e1e4f412d3179a1d8c4e6ed44f13cd1b8f68a096f353fcb115e',
  })
  @IsString()
  @MinLength(1)
  hash!: string;
}
