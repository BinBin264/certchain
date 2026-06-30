import { ApiProperty } from '@nestjs/swagger';
import { UserRole } from 'src/generated/prisma/enums';

export class AuthUserDto {
  @ApiProperty({ example: 'clw9x2k3f0000v8o8h7b1a2c3' })
  id!: string;

  @ApiProperty({ example: 'Nguyen Van A' })
  fullName!: string;

  @ApiProperty({ example: 'manager@certchain.edu.vn' })
  email!: string;

  @ApiProperty({ enum: UserRole, example: UserRole.ISSUER_MANAGER })
  role!: UserRole;

  @ApiProperty({ example: 'org_certchain_academy' })
  organizationId!: string;
}

export class AuthResponseDto {
  @ApiProperty({ example: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...' })
  accessToken!: string;

  @ApiProperty({ example: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.refresh...' })
  refreshToken!: string;

  @ApiProperty({ type: AuthUserDto })
  user!: AuthUserDto;
}
