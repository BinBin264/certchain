import { Body, Controller, Get, Param, Patch, Post, UseGuards } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiForbiddenResponse,
  ApiOkResponse,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { Roles } from 'src/common/decorators/roles.decorator';
import { CurrentUser } from 'src/common/decorators/current-user.decorator';
import { JwtAuthGuard } from 'src/common/guards/jwt-auth.guard';
import { RolesGuard } from 'src/common/guards/roles.guard';
import { UserRole } from 'src/generated/prisma/enums';
import {
  forbiddenResponseExample,
  unauthorizedResponseExample,
} from 'src/swagger/error-response.examples';
import { AdminService } from './admin.service';

@ApiTags('admin')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ description: 'Missing, invalid, or expired access token.', example: unauthorizedResponseExample })
@ApiForbiddenResponse({ description: 'Authenticated user does not have ADMIN role.', example: forbiddenResponseExample })
@Controller('admin')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.ADMIN)
export class AdminController {
  constructor(private adminService: AdminService) {}

  @Get('summary')
  @ApiOkResponse({ description: 'Platform-level dashboard summary.' })
  getSummary() {
    return this.adminService.getSummary();
  }

  @Get('managers')
  @ApiOkResponse({ description: 'Issuer manager accounts across all organizations.' })
  getManagers() {
    return this.adminService.getManagers();
  }

  @Patch('managers/:id/status')
  @ApiOkResponse({ description: 'Updated issuer manager account status.' })
  updateManagerStatus(
    @Param('id') id: string,
    @Body() body: { status: 'ACTIVE' | 'DISABLED' | 'PENDING_INVITE' },
  ) {
    return this.adminService.updateManagerStatus(id, body.status);
  }

  @Get('payments')
  @ApiOkResponse({ description: 'Platform payment orders and SePay IPN logs.' })
  getPayments() {
    return this.adminService.getPayments();
  }

  @Get('blockchain')
  @ApiOkResponse({ description: 'Solana issuer wallet balance and deployment status.' })
  getBlockchainStatus() {
    return this.adminService.getBlockchainStatus();
  }

  @Get('prompts')
  @ApiOkResponse({ description: 'Certificate OCR prompt templates.' })
  getPrompts() {
    return this.adminService.getPromptTemplates();
  }

  @Post('prompts')
  @ApiOkResponse({ description: 'Created certificate OCR prompt template.' })
  createPrompt(
    @Body() body: { certificateType: string; displayName: string; promptText: string; isActive?: boolean },
    @CurrentUser() user: any,
  ) {
    return this.adminService.createPromptTemplate(body, user.id);
  }

  @Patch('prompts/:certificateType')
  @ApiOkResponse({ description: 'Updated certificate OCR prompt template.' })
  updatePrompt(
    @Param('certificateType') certificateType: string,
    @Body() body: { promptText?: string; isActive?: boolean },
    @CurrentUser() user: any,
  ) {
    return this.adminService.updatePromptTemplate(certificateType, body, user.id);
  }
}
