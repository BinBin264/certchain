import { Body, Controller, Get, Headers, Param, Post, UseGuards } from '@nestjs/common';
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
import { BillingService } from './billing.service';
import { CreateSlotPurchaseDto } from './dto/create-slot-purchase.dto';
import { SePayWebhookDto } from './dto/sepay-webhook.dto';

@ApiTags('billing')
@Controller('billing')
export class BillingController {
  constructor(private billingService: BillingService) {}

  @Get('slots')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @ApiUnauthorizedResponse({ description: 'Missing, invalid, or expired access token.', example: unauthorizedResponseExample })
  @ApiOkResponse({ description: 'Certificate blockchain slot quota summary.' })
  getSlotSummary(@CurrentUser() user: any) {
    return this.billingService.getSummary(user.organizationId);
  }

  @Post('slot-purchases')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ISSUER_MANAGER)
  @ApiForbiddenResponse({ description: 'Authenticated user does not have ISSUER_MANAGER role.', example: forbiddenResponseExample })
  @ApiOkResponse({ description: 'Created SePay slot purchase order.' })
  createSlotPurchase(@Body() dto: CreateSlotPurchaseDto, @CurrentUser() user: any) {
    return this.billingService.createSlotPurchase(dto, user.organizationId, user.id);
  }

  @Post('slot-purchases/:paymentCode/sandbox-confirm')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ISSUER_MANAGER)
  @ApiForbiddenResponse({ description: 'Authenticated user does not have ISSUER_MANAGER role.', example: forbiddenResponseExample })
  @ApiOkResponse({ description: 'Confirmed a SePay sandbox slot purchase after success redirect.' })
  confirmSandboxSlotPurchase(@Param('paymentCode') paymentCode: string, @CurrentUser() user: any) {
    return this.billingService.confirmSandboxSlotPurchase(paymentCode, user.organizationId);
  }

  @Post('sepay/webhook')
  @ApiOkResponse({ description: 'SePay webhook accepted.', example: { success: true } })
  async handleSePayWebhook(
    @Body() dto: SePayWebhookDto,
    @Headers('authorization') authorization?: string,
    @Headers('x-secret-key') secretKey?: string,
  ) {
    await this.billingService.handleSePayWebhook(dto, authorization, secretKey);
    return { success: true };
  }
}
