import { ApiProperty } from '@nestjs/swagger';
import { IsEmail } from 'class-validator';

export class ResendVerificationDto {
  @ApiProperty({ example: 'manager@certchain.edu.vn' })
  @IsEmail()
  email!: string;
}

