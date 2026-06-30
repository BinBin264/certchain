import { Injectable } from '@nestjs/common';
import { PrismaService } from 'src/infrastructures/prisma/prisma.service';

@Injectable()
export class DashboardService {
  constructor(private prisma: PrismaService) {}

  async getSummary(organizationId: string) {
    const [
      total,
      pendingOcr,
      pendingApproval,
      issued,
      revoked,
      usedSlots,
      recentCertificates,
      approvalQueue,
      blockchainActivities,
      organization,
    ] = await Promise.all([
      this.prisma.certificate.count({ where: { organizationId } }),

      this.prisma.certificate.count({
        where: { organizationId, status: 'PENDING_OCR_REVIEW' },
      }),

      this.prisma.certificate.count({
        where: { organizationId, status: 'PENDING_APPROVAL' },
      }),

      this.prisma.certificate.count({
        where: { organizationId, status: 'ISSUED' },
      }),

      this.prisma.certificate.count({
        where: { organizationId, status: 'REVOKED' },
      }),

      this.prisma.certificateBlockchainRecord.count({
        where: { txStatus: 'CONFIRMED', certificate: { organizationId } },
      }),

      this.prisma.certificate.findMany({
        where: { organizationId },
        orderBy: { createdAt: 'desc' },
        take: 5,
        select: {
          id: true,
          certificateId: true,
          candidateFullName: true,
          certificateName: true,
          status: true,
          issueDate: true,
          blockchainRecord: { select: { txStatus: true } },
        },
      }),

      this.prisma.certificate.findMany({
        where: { organizationId, status: 'PENDING_APPROVAL' },
        orderBy: { updatedAt: 'desc' },
        take: 5,
        select: {
          id: true,
          certificateId: true,
          candidateFullName: true,
          updatedAt: true,
          createdBy: { select: { fullName: true } },
        },
      }),

      this.prisma.certificateBlockchainRecord.findMany({
        where: { certificate: { organizationId } },
        orderBy: { submittedAt: 'desc' },
        take: 4,
        select: {
          txSignature: true,
          txStatus: true,
          submittedAt: true,
          certificate: { select: { certificateId: true } },
        },
      }),

      this.prisma.organization.findUnique({
        where: { id: organizationId },
        select: { name: true, certificateSlotLimit: true },
      }),
    ]);

    const totalSlots = organization?.certificateSlotLimit ?? 0;

    return {
      organizationName: organization?.name ?? '',
      slots: {
        total: totalSlots,
        used: usedSlots,
        remaining: Math.max(0, totalSlots - usedSlots),
      },
      stats: [
        { label: 'Total Certificates', value: total },
        { label: 'Pending OCR Review', value: pendingOcr },
        { label: 'Pending Approval', value: pendingApproval },
        { label: 'Issued Certificates', value: issued },
        { label: 'Revoked Certificates', value: revoked },
        { label: 'Blockchain Slots Left', value: Math.max(0, totalSlots - usedSlots) },
      ],
      recentCertificates: recentCertificates.map((c) => ({
        id: c.certificateId,
        candidateName: c.candidateFullName,
        certificateName: c.certificateName,
        status: c.status,
        issuedDate: c.issueDate,
        blockchainStatus: c.blockchainRecord?.txStatus ?? null,
      })),
      approvalQueue: approvalQueue.map((c) => ({
        id: c.certificateId,
        candidateName: c.candidateFullName,
        submittedBy: c.createdBy.fullName,
        submittedTime: c.updatedAt,
      })),
      blockchainActivities: blockchainActivities.map((b) => ({
        certificateId: b.certificate.certificateId,
        txHash: b.txSignature,
        status: b.txStatus,
        timestamp: b.submittedAt,
      })),
    };
  }
}
