import { Body, Controller, Get, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiTags, ApiUnauthorizedResponse } from '@nestjs/swagger';
import { CurrentUser } from 'src/common/decorators/current-user.decorator';
import { JwtAuthGuard } from 'src/common/guards/jwt-auth.guard';
import { unauthorizedResponseExample } from 'src/swagger/error-response.examples';
import { AuthService } from './auth.service';
import { AuthResponseDto } from './dto/auth-response.dto';
import { LoginDto } from './dto/login.dto';
import { MessageResponseDto } from './dto/message-response.dto';
import { RefreshDto } from './dto/refresh.dto';
import { RegisterResponseDto } from './dto/register-response.dto';
import { RegisterDto } from './dto/register.dto';
import { ResendVerificationDto } from './dto/resend-verification.dto';
import { VerifyEmailDto } from './dto/verify-email.dto';

const authResponseExample = {
  accessToken: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...',
  refreshToken: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.refresh...',
  user: {
    id: 'clw9x2k3f0000v8o8h7b1a2c3',
    fullName: 'Nguyen Van A',
    email: 'manager@certchain.edu.vn',
    role: 'ISSUER_MANAGER',
    organizationId: 'org_certchain_academy',
  },
};

const profileResponseExample = {
  id: 'clw9x2k3f0000v8o8h7b1a2c3',
  email: 'manager@certchain.edu.vn',
  role: 'ISSUER_MANAGER',
  organizationId: 'org_certchain_academy',
};

const registerResponseExample = {
  id: 'clw9x2k3f0000v8o8h7b1a2c3',
  email: 'manager@certchain.edu.vn',
  fullName: 'Nguyen Van A',
  organizationName: 'CertChain Academy',
  status: 'PENDING_INVITE',
};

const verifyEmailResponseExample = {
  message: 'Email verified successfully. You can now login.',
};

const resendEmailResponseExample = {
  message:
    'If this email is eligible for verification, a verification email has been sent.',
};

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(private authService: AuthService) {}

  @Post('login')
  @ApiOkResponse({ description: 'Login successfully.', example: authResponseExample })
  login(@Body() dto: LoginDto): Promise<AuthResponseDto> {
    return this.authService.login(dto);
  }

  @Post('register')
  @ApiOkResponse({ description: 'Register organization manager successfully.', example: registerResponseExample })
  register(@Body() dto: RegisterDto): Promise<RegisterResponseDto> {
    return this.authService.register(dto);
  }

  @Get('verify-email')
  @ApiOkResponse({ description: 'Verify organization email successfully.', example: verifyEmailResponseExample })
  verifyEmail(@Query() dto: VerifyEmailDto): Promise<MessageResponseDto> {
    return this.authService.verifyEmail(dto.token);
  }

  @Post('resend-verification')
  @ApiOkResponse({ description: 'Resend verification email.', example: resendEmailResponseExample })
  resendVerification(@Body() dto: ResendVerificationDto): Promise<MessageResponseDto> {
    return this.authService.resendVerification(dto.email);
  }

  @Post('refresh')
  @ApiOkResponse({ description: 'Refresh token successfully.', example: authResponseExample })
  refresh(@Body() dto: RefreshDto): Promise<AuthResponseDto> {
    return this.authService.refresh(dto.refreshToken);
  }

  @Post('logout')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiUnauthorizedResponse({ description: 'Missing, invalid, or expired access token.', example: unauthorizedResponseExample })
  @ApiOkResponse({ description: 'Logout successfully.', example: null })
  logout(@CurrentUser() user: any) {
    return this.authService.logout(user.id);
  }

  @Get('profile')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiUnauthorizedResponse({ description: 'Missing, invalid, or expired access token.', example: unauthorizedResponseExample })
  @ApiOkResponse({ description: 'Current authenticated user profile.', example: profileResponseExample })
  getProfile(@CurrentUser() user: any) {
    return user;
  }
}
