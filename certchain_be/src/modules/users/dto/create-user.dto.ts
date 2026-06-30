import { ApiProperty } from '@nestjs/swagger';
import { IsEmail, IsEnum, IsOptional, IsString, MinLength } from 'class-validator';
import { UserRole } from 'src/generated/prisma/enums';

export class CreateUserDto {
  @ApiProperty({ example: 'Tran Thi B' })
  @IsString()
  fullName!: string;

  @ApiProperty({ example: 'staff@certchain.edu.vn' })
  @IsEmail()
  email!: string;

  @ApiProperty({
    example: '123456',
    required: false,
    description: 'Optional. If omitted, staff password defaults to 123456.',
  })
  @IsOptional()
  @IsString()
  @MinLength(6)
  password?: string;

  @ApiProperty({
    enum: UserRole,
    example: UserRole.ISSUER_STAFF,
    required: false,
    description: 'Deprecated. Managers can only create ISSUER_STAFF accounts.',
  })
  @IsOptional()
  @IsEnum(UserRole)
  role?: UserRole;
}
