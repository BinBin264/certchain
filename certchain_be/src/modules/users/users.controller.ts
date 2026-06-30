import { Body, Controller, Get, Param, Patch, Post, UseGuards } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiForbiddenResponse,
  ApiOkResponse,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { CurrentUser } from 'src/common/decorators/current-user.decorator';
import { Roles } from 'src/common/decorators/roles.decorator';
import { JwtAuthGuard } from 'src/common/guards/jwt-auth.guard';
import { RolesGuard } from 'src/common/guards/roles.guard';
import { UserRole } from 'src/generated/prisma/enums';
import {
  forbiddenResponseExample,
  unauthorizedResponseExample,
} from 'src/swagger/error-response.examples';
import { ChangePasswordDto } from './dto/change-password.dto';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateRoleDto } from './dto/update-role.dto';
import { UpdateStatusDto } from './dto/update-status.dto';
import { UsersService } from './users.service';

const userResponseExample = {
  id: 'clw9x2k3f0001v8o8a9c4d5e6',
  fullName: 'Tran Thi B',
  email: 'staff@certchain.edu.vn',
  role: 'ISSUER_STAFF',
  status: 'ACTIVE',
  lastLoginAt: '2026-04-21T08:15:00.000Z',
  createdAt: '2026-04-21T07:30:00.000Z',
  stats: {
    certificatesCreated: 12,
  },
};

@ApiTags('users')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ description: 'Missing, invalid, or expired access token.', example: unauthorizedResponseExample })
@Controller('users')
@UseGuards(JwtAuthGuard, RolesGuard)
export class UsersController {
  constructor(private usersService: UsersService) {}

  // Cả staff và manager đều xem được danh sách
  @Get()
  @ApiOkResponse({
    description: 'List users in the current issuer organization.',
    example: [userResponseExample],
  })
  findAll(@CurrentUser() user: any) {
    return this.usersService.findAll(user.organizationId);
  }

  // Chỉ manager mới tạo được user
  @Post()
  @Roles(UserRole.ISSUER_MANAGER)
  @ApiForbiddenResponse({ description: 'Authenticated user does not have ISSUER_MANAGER role.', example: forbiddenResponseExample })
  @ApiOkResponse({ description: 'Created user.', example: userResponseExample })
  create(@Body() dto: CreateUserDto, @CurrentUser() user: any) {
    return this.usersService.create(dto, user.organizationId);
  }

  @Patch('me/password')
  @ApiOkResponse({ description: 'Changed current user password.' })
  changePassword(@Body() dto: ChangePasswordDto, @CurrentUser() user: any) {
    return this.usersService.changeOwnPassword(user.id, dto);
  }

  @Post(':id/reset-password')
  @Roles(UserRole.ISSUER_MANAGER)
  @ApiForbiddenResponse({ description: 'Authenticated user does not have ISSUER_MANAGER role.', example: forbiddenResponseExample })
  @ApiOkResponse({ description: 'Reset staff password to default 123456.', example: userResponseExample })
  resetPassword(@Param('id') id: string, @CurrentUser() user: any) {
    return this.usersService.resetStaffPassword(id, user.organizationId);
  }

  @Patch(':id/role')
  @Roles(UserRole.ISSUER_MANAGER)
  @ApiForbiddenResponse({ description: 'Authenticated user does not have ISSUER_MANAGER role.', example: forbiddenResponseExample })
  @ApiOkResponse({ description: 'Updated user role.', example: userResponseExample })
  updateRole(
    @Param('id') id: string,
    @Body() dto: UpdateRoleDto,
    @CurrentUser() user: any,
  ) {
    return this.usersService.updateRole(id, dto, user.organizationId);
  }

  @Patch(':id/status')
  @Roles(UserRole.ISSUER_MANAGER)
  @ApiForbiddenResponse({ description: 'Authenticated user does not have ISSUER_MANAGER role.', example: forbiddenResponseExample })
  @ApiOkResponse({ description: 'Updated user status.', example: userResponseExample })
  updateStatus(
    @Param('id') id: string,
    @Body() dto: UpdateStatusDto,
    @CurrentUser() user: any,
  ) {
    return this.usersService.updateStatus(id, dto, user.organizationId);
  }
}
