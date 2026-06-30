import { Controller, Get, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiTags, ApiUnauthorizedResponse } from '@nestjs/swagger';
import { CurrentUser } from 'src/common/decorators/current-user.decorator';
import { JwtAuthGuard } from 'src/common/guards/jwt-auth.guard';
import { unauthorizedResponseExample } from 'src/swagger/error-response.examples';
import { DashboardService } from './dashboard.service';

const dashboardResponseExample = {
  organizationName: 'CertChain Academy',
  stats: [
    { label: 'Total Certificates', value: 128 },
    { label: 'Pending OCR Review', value: 8 },
    { label: 'Pending Approval', value: 5 },
    { label: 'Issued Certificates', value: 102 },
    { label: 'Revoked Certificates', value: 2 },
  ],
  recentCertificates: [
    {
      id: 'CC-2026-0012',
      candidateName: 'Nguyen Van A',
      certificateName: 'Blockchain Fundamentals Certificate',
      status: 'PENDING_APPROVAL',
      issuedDate: '2026-04-21T00:00:00.000Z',
      blockchainStatus: 'NOT_SUBMITTED',
    },
  ],
  approvalQueue: [
    {
      id: 'CC-2026-0012',
      candidateName: 'Nguyen Van A',
      submittedBy: 'Tran Thi B',
      submittedTime: '2026-04-21T08:15:00.000Z',
    },
  ],
  blockchainActivities: [
    {
      certificateId: 'CC-2026-0011',
      txHash: '5m3Wv9B2xq...8zP1',
      status: 'CONFIRMED',
      timestamp: '2026-04-21T08:30:00.000Z',
    },
  ],
};

@ApiTags('dashboard')
@ApiBearerAuth()
@Controller('dashboard')
@UseGuards(JwtAuthGuard)
export class DashboardController {
  constructor(private dashboardService: DashboardService) {}

  @Get()
  @ApiUnauthorizedResponse({ description: 'Missing, invalid, or expired access token.', example: unauthorizedResponseExample })
  @ApiOkResponse({
    description: 'Issuer dashboard summary.',
    example: dashboardResponseExample,
  })
  getSummary(@CurrentUser() user: any) {
    return this.dashboardService.getSummary(user.organizationId);
  }
}
