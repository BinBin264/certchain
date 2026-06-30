import { ApiProperty } from '@nestjs/swagger';
import { UserStatus } from 'src/generated/prisma/enums';

export class RegisterResponseDto {
  @ApiProperty({ example: 'clw9x2k3f0000v8o8h7b1a2c3' })
  id!: string;

  @ApiProperty({ example: 'manager@certchain.edu.vn' })
  email!: string;

  @ApiProperty({ example: 'Nguyen Van A' })
  fullName!: string;

  @ApiProperty({ example: 'CertChain Academy' })
  organizationName!: string;

  @ApiProperty({ enum: UserStatus, example: UserStatus.PENDING_INVITE })
  status!: UserStatus;
}
