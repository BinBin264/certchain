import { ApiProperty } from '@nestjs/swagger';
import { IsEnum } from 'class-validator';
import { UserRole } from 'src/generated/prisma/enums';

export class UpdateRoleDto {
  @ApiProperty({ enum: UserRole, example: UserRole.ISSUER_MANAGER })
  @IsEnum(UserRole)
  role!: UserRole;
}
