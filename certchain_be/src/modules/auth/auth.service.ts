import {
  ConflictException,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import * as nodemailer from 'nodemailer';
import { UserRole, UserStatus } from 'src/generated/prisma/enums';
import { PrismaService } from 'src/infrastructures/prisma/prisma.service';
import { AuthResponseDto } from './dto/auth-response.dto';
import { LoginDto } from './dto/login.dto';
import { MessageResponseDto } from './dto/message-response.dto';
import { RegisterResponseDto } from './dto/register-response.dto';
import { RegisterDto } from './dto/register.dto';

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);
  private transporter: nodemailer.Transporter | null | undefined;

  constructor(
    private prisma: PrismaService,
    private jwt: JwtService,
    private config: ConfigService,
  ) {}

  async login(dto: LoginDto): Promise<AuthResponseDto> {
    const email = dto.email.trim().toLowerCase();
    const user = await this.prisma.user.findUnique({ where: { email } });
    if (!user) throw new UnauthorizedException('Invalid credentials');

    const passwordMatch = await bcrypt.compare(dto.password, user.passwordHash);
    if (!passwordMatch) throw new UnauthorizedException('Invalid credentials');

    if (user.status === 'PENDING_INVITE') {
      throw new UnauthorizedException(
        'Email is not verified. Please verify your organization email first.',
      );
    }
    if (user.status !== 'ACTIVE') throw new UnauthorizedException('Account is not active');

    const tokens = await this.generateTokens(user);

    await this.prisma.user.update({
      where: { id: user.id },
      data: {
        lastLoginAt: new Date(),
        refreshTokenHash: await bcrypt.hash(tokens.refreshToken, 10),
      },
    });

    return { ...tokens, user: { id: user.id, fullName: user.fullName, email: user.email, role: user.role, organizationId: user.organizationId } };
  }

  async register(dto: RegisterDto): Promise<RegisterResponseDto> {
    const email = dto.email.trim().toLowerCase();

    const existing = await this.prisma.user.findUnique({
      where: { email },
      select: { id: true },
    });
    if (existing) throw new ConflictException('Email already exists');

    const organizationCode = await this.generateOrganizationCode(dto.organizationName);
    const passwordHash = await bcrypt.hash(dto.password, 10);

    const result = await this.prisma.$transaction(async (tx) => {
      const organization = await tx.organization.create({
        data: {
          name: dto.organizationName.trim(),
          code: organizationCode,
        },
      });

      const user = await tx.user.create({
        data: {
          organizationId: organization.id,
          fullName: dto.fullName.trim(),
          email,
          passwordHash,
          role: UserRole.ISSUER_MANAGER,
          status: UserStatus.PENDING_INVITE,
        },
        select: {
          id: true,
          email: true,
          fullName: true,
          status: true,
        },
      });

      return {
        user,
        organization,
      };
    });

    await this.sendVerificationEmail({
      userId: result.user.id,
      email: result.user.email,
      fullName: result.user.fullName,
      organizationName: result.organization.name,
    });

    return {
      id: result.user.id,
      email: result.user.email,
      fullName: result.user.fullName,
      organizationName: result.organization.name,
      status: result.user.status,
    };
  }

  async verifyEmail(token: string): Promise<MessageResponseDto> {
    const payload = await this.verifyEmailToken(token);

    const user = await this.prisma.user.findUnique({
      where: { id: payload.sub },
      select: { id: true, email: true, status: true },
    });

    if (!user || user.email !== payload.email) {
      throw new UnauthorizedException('Invalid verification token');
    }

    if (user.status === UserStatus.DISABLED) {
      throw new UnauthorizedException('Account is disabled');
    }

    if (user.status === UserStatus.PENDING_INVITE) {
      await this.prisma.user.update({
        where: { id: user.id },
        data: { status: UserStatus.ACTIVE },
      });
    }

    return { message: 'Email verified successfully. You can now login.' };
  }

  async resendVerification(emailInput: string): Promise<MessageResponseDto> {
    const email = emailInput.trim().toLowerCase();
    const user = await this.prisma.user.findUnique({
      where: { email },
      select: {
        id: true,
        email: true,
        fullName: true,
        status: true,
        organization: { select: { name: true } },
      },
    });

    if (user && user.status === UserStatus.PENDING_INVITE) {
      await this.sendVerificationEmail({
        userId: user.id,
        email: user.email,
        fullName: user.fullName,
        organizationName: user.organization.name,
      });
    }

    return {
      message:
        'If this email is eligible for verification, a verification email has been sent.',
    };
  }

  async refresh(refreshToken: string): Promise<AuthResponseDto> {
    let payload: any;
    try {
      payload = this.jwt.verify(refreshToken, {
        secret: this.config.get('JWT_REFRESH_SECRET'),
      });
    } catch {
      throw new UnauthorizedException('Invalid or expired refresh token');
    }

    const user = await this.prisma.user.findUnique({ where: { id: payload.sub } });
    if (!user || !user.refreshTokenHash) throw new UnauthorizedException('Session expired');

    const tokenMatch = await bcrypt.compare(refreshToken, user.refreshTokenHash);
    if (!tokenMatch) throw new UnauthorizedException('Refresh token mismatch');

    if (user.status !== 'ACTIVE') throw new UnauthorizedException('Account is not active');

    // Token rotation — tạo cặp token mới, vô hiệu hoá token cũ
    const tokens = await this.generateTokens(user);

    await this.prisma.user.update({
      where: { id: user.id },
      data: { refreshTokenHash: await bcrypt.hash(tokens.refreshToken, 10) },
    });

    return { ...tokens, user: { id: user.id, fullName: user.fullName, email: user.email, role: user.role, organizationId: user.organizationId } };
  }

  async logout(userId: string): Promise<void> {
    await this.prisma.user.update({
      where: { id: userId },
      data: { refreshTokenHash: null },
    });
  }

  private async generateTokens(user: { id: string; email: string; role: string; organizationId: string }) {
    const payload = { sub: user.id, email: user.email, role: user.role, organizationId: user.organizationId };

    const [accessToken, refreshToken] = await Promise.all([
      this.jwt.signAsync(payload, {
        secret: this.config.get('JWT_ACCESS_SECRET'),
        expiresIn: this.config.get('JWT_ACCESS_EXPIRES_IN', '1d'),
      }),
      this.jwt.signAsync(payload, {
        secret: this.config.get('JWT_REFRESH_SECRET'),
        expiresIn: this.config.get('JWT_REFRESH_EXPIRES_IN', '7d'),
      }),
    ]);

    return { accessToken, refreshToken };
  }

  private async sendVerificationEmail(input: {
    userId: string;
    email: string;
    fullName: string;
    organizationName: string;
  }) {
    const token = await this.jwt.signAsync(
      {
        sub: input.userId,
        email: input.email,
        purpose: 'email_verification',
      },
      {
        secret: this.getEmailVerifySecret(),
        expiresIn: this.config.get('JWT_EMAIL_VERIFY_EXPIRES_IN', '1d'),
      },
    );

    const appBaseUrl = this.config.get('APP_BASE_URL', 'http://localhost:3000').replace(/\/$/, '');
    const verifyUrl = `${appBaseUrl}/verify-email?token=${encodeURIComponent(token)}`;

    const transporter = this.getTransporter();
    if (!transporter) {
      this.logger.warn(
        `SMTP is not configured. Verification URL for ${input.email}: ${verifyUrl}`,
      );
      return;
    }

    const from =
      this.config.get<string>('SMTP_FROM') ??
      this.config.get<string>('SMTP_USER') ??
      'no-reply@certchain.local';

    await transporter.sendMail({
      from,
      to: input.email,
      subject: '[CertChain] Verify your organization email',
      text: [
        `Hello ${input.fullName},`,
        '',
        `Please verify your organization email for "${input.organizationName}".`,
        `Verification link: ${verifyUrl}`,
        '',
        'If you did not request this, you can ignore this email.',
      ].join('\n'),
      html: `
        <p>Hello <strong>${this.escapeHtml(input.fullName)}</strong>,</p>
        <p>Please verify your organization email for "<strong>${this.escapeHtml(input.organizationName)}</strong>".</p>
        <p><a href="${verifyUrl}" target="_blank" rel="noopener noreferrer">Verify organization email</a></p>
        <p>If you did not request this, you can ignore this email.</p>
      `,
    });
  }

  private async verifyEmailToken(token: string): Promise<{
    sub: string;
    email: string;
    purpose: string;
  }> {
    try {
      const payload = this.jwt.verify(token, {
        secret: this.getEmailVerifySecret(),
      }) as {
        sub: string;
        email: string;
        purpose: string;
      };

      if (payload.purpose !== 'email_verification') {
        throw new UnauthorizedException('Invalid verification token');
      }

      return payload;
    } catch {
      throw new UnauthorizedException('Invalid or expired verification token');
    }
  }

  private getEmailVerifySecret() {
    return this.config.get<string>('JWT_EMAIL_VERIFY_SECRET')
      ?? this.config.get<string>('JWT_ACCESS_SECRET')
      ?? 'email_verify_fallback_secret';
  }

  private getTransporter() {
    if (this.transporter !== undefined) return this.transporter;

    const host = this.config.get<string>('SMTP_HOST');
    const port = Number(this.config.get<string>('SMTP_PORT', '587'));
    const user = this.config.get<string>('SMTP_USER');
    const pass = this.config.get<string>('SMTP_PASS');

    if (!host || !Number.isFinite(port) || !user || !pass) {
      this.transporter = null;
      return this.transporter;
    }

    const secureConfig = this.config.get<string>('SMTP_SECURE');
    const secure =
      secureConfig !== undefined ? secureConfig === 'true' : port === 465;

    this.transporter = nodemailer.createTransport({
      host,
      port,
      secure,
      auth: { user, pass },
    });

    return this.transporter;
  }

  private escapeHtml(value: string) {
    return value
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  private async generateOrganizationCode(organizationName: string) {
    const normalizedBase = organizationName
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 24) || 'ORG';

    let attempt = 0;
    while (attempt < 10_000) {
      const suffix = attempt === 0 ? '' : `_${attempt}`;
      const candidate = `${normalizedBase}${suffix}`.slice(0, 32);
      const existing = await this.prisma.organization.findUnique({
        where: { code: candidate },
        select: { id: true },
      });
      if (!existing) return candidate;
      attempt += 1;
    }

    // practically unreachable, fallback vẫn đảm bảo unique bằng timestamp
    return `ORG_${Date.now()}`;
  }
}
