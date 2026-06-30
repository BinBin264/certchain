import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { UserRole } from 'src/generated/prisma/enums';
import { PrismaService } from 'src/infrastructures/prisma/prisma.service';
import { ChangePasswordDto } from './dto/change-password.dto';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateRoleDto } from './dto/update-role.dto';
import { UpdateStatusDto } from './dto/update-status.dto';

const DEFAULT_STAFF_PASSWORD = '123456';

const userSelect = {
  id: true,
  fullName: true,
  email: true,
  role: true,
  status: true,
  lastLoginAt: true,
  createdAt: true,
  _count: { select: { createdCertificates: true } },
};

@Injectable()
export class UsersService {
  constructor(private prisma: PrismaService) {}

  async findAll(organizationId: string) {
    const users = await this.prisma.user.findMany({
      where: { organizationId },
      select: userSelect,
      orderBy: { createdAt: 'desc' },
    });

    return users.map(this.formatUser);
  }

  async create(dto: CreateUserDto, organizationId: string) {
    const email = dto.email.trim().toLowerCase();
    const existing = await this.prisma.user.findUnique({ where: { email } });
    if (existing) throw new ConflictException('Email already exists');

    const passwordHash = await bcrypt.hash(dto.password?.trim() || DEFAULT_STAFF_PASSWORD, 10);

    const user = await this.prisma.user.create({
      data: {
        organizationId,
        fullName: dto.fullName.trim(),
        email,
        passwordHash,
        role: UserRole.ISSUER_STAFF,
      },
      select: userSelect,
    });

    return this.formatUser(user);
  }

  async updateRole(userId: string, dto: UpdateRoleDto, organizationId: string) {
    const userInOrg = await this.findOneInOrg(userId, organizationId);

    if (userInOrg.role === UserRole.ISSUER_MANAGER || dto.role !== UserRole.ISSUER_STAFF) {
      throw new BadRequestException(
        'Managers are created through organization registration. Staff management cannot promote users to manager.',
      );
    }

    const user = await this.prisma.user.update({
      where: { id: userId },
      data: { role: UserRole.ISSUER_STAFF },
      select: userSelect,
    });

    return this.formatUser(user);
  }

  async updateStatus(userId: string, dto: UpdateStatusDto, organizationId: string) {
    await this.findOneInOrg(userId, organizationId);

    const user = await this.prisma.user.update({
      where: { id: userId },
      data: { status: dto.status },
      select: userSelect,
    });

    return this.formatUser(user);
  }

  async resetStaffPassword(userId: string, organizationId: string) {
    const userInOrg = await this.findOneInOrg(userId, organizationId);
    if (userInOrg.role !== UserRole.ISSUER_STAFF) {
      throw new BadRequestException('Only staff passwords can be reset from Staff Management');
    }

    const user = await this.prisma.user.update({
      where: { id: userId },
      data: {
        passwordHash: await bcrypt.hash(DEFAULT_STAFF_PASSWORD, 10),
        refreshTokenHash: null,
      },
      select: userSelect,
    });

    return {
      ...this.formatUser(user),
      temporaryPassword: DEFAULT_STAFF_PASSWORD,
    };
  }

  async changeOwnPassword(userId: string, dto: ChangePasswordDto) {
    if (dto.currentPassword === dto.newPassword) {
      throw new BadRequestException('New password must be different from current password');
    }

    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new NotFoundException('User not found');

    const passwordMatch = await bcrypt.compare(dto.currentPassword, user.passwordHash);
    if (!passwordMatch) throw new UnauthorizedException('Current password is incorrect');

    await this.prisma.user.update({
      where: { id: userId },
      data: {
        passwordHash: await bcrypt.hash(dto.newPassword, 10),
        refreshTokenHash: null,
      },
    });

    return { message: 'Password changed successfully' };
  }

  private async findOneInOrg(userId: string, organizationId: string) {
    const user = await this.prisma.user.findFirst({
      where: { id: userId, organizationId },
    });
    if (!user) throw new NotFoundException('User not found');
    return user;
  }

  private formatUser(user: any) {
    return {
      id: user.id,
      fullName: user.fullName,
      email: user.email,
      role: user.role,
      status: user.status,
      lastLoginAt: user.lastLoginAt,
      createdAt: user.createdAt,
      stats: {
        certificatesCreated: user._count.createdCertificates,
      },
    };
  }
}
