import { apiFetch } from "@/lib/api/client"
import type {
  BlockchainActivityItem,
  BlockchainTxStatus,
  DashboardCertificateRow,
  DashboardStat,
  IssuerDashboardData,
} from "@/types/dashboard"

interface BackendDashboardSummary {
  organizationName: string
  stats: Array<{ label: string; value: number; delta?: string; accent?: DashboardStat["accent"] }>
  recentCertificates: Array<{
    id: string
    candidateName: string
    certificateName: string
    status: string
    issuedDate: string
    blockchainStatus: string | null
  }>
  approvalQueue: Array<{
    id: string
    candidateName: string
    submittedBy: string
    submittedTime: string
  }>
  blockchainActivities: Array<{
    certificateId: string
    txHash: string | null
    status: string
    timestamp: string | null
  }>
}

export interface BlockchainDeploymentStatus {
  configured: boolean
  connected: boolean
  network: string
  cluster: string
  rpcUrl: string
  programId: string
  issuerWalletAddress: string | null
  issuerConfigAddress: string | null
  error?: string
}

export async function getDashboardSummary(): Promise<IssuerDashboardData> {
  const data = await apiFetch<BackendDashboardSummary>("/dashboard")

  return {
    organizationName: data.organizationName || "Issuer Organization",
    role: "MANAGER",
    stats: data.stats.map((stat, index) => ({
      label: stat.label,
      value: stat.value,
      delta: stat.delta ?? "Live",
      accent: stat.accent ?? (index === 3 ? "green" : index === 0 ? "navy" : "gray"),
    })),
    quickActions: [],
    recentCertificates: data.recentCertificates.map((item): DashboardCertificateRow => ({
      id: item.id,
      candidateName: item.candidateName,
      certificateName: item.certificateName,
      status: mapWorkflowStatus(item.status),
      issuedDate: formatDate(item.issuedDate),
      blockchainStatus: mapTxStatus(item.blockchainStatus),
    })),
    approvalQueue: data.approvalQueue.map((item) => ({
      id: item.id,
      candidateName: item.candidateName,
      submittedBy: item.submittedBy,
      submittedTime: formatDateTime(item.submittedTime),
    })),
    blockchainActivities: data.blockchainActivities
      .filter((item) => item.txHash)
      .map((item): BlockchainActivityItem => ({
        certificateId: item.certificateId,
        txHash: item.txHash ?? "",
        status: mapTxStatus(item.status),
        timestamp: formatDateTime(item.timestamp),
      })),
    verificationAnalytics: {
      totalRequests: 0,
      validVerifications: 0,
      invalidOrMismatch: 0,
      revokedChecks: 0,
    },
  }
}

export function getBlockchainStatus(): Promise<BlockchainDeploymentStatus> {
  return apiFetch<BlockchainDeploymentStatus>("/blockchain/status")
}

function mapWorkflowStatus(status: string): DashboardCertificateRow["status"] {
  if (status === "PENDING_OCR_REVIEW") return "PENDING_OCR"
  if (
    status === "DRAFT" ||
    status === "PENDING_APPROVAL" ||
    status === "APPROVED" ||
    status === "ISSUING" ||
    status === "ISSUED" ||
    status === "REVOKED" ||
    status === "REJECTED"
  ) {
    return status
  }
  return "DRAFT"
}

function mapTxStatus(status?: string | null): BlockchainTxStatus {
  if (status === "PENDING" || status === "CONFIRMED" || status === "FAILED") return status
  return "NOT_SUBMITTED"
}

function formatDate(value?: string | null) {
  if (!value) return ""
  const date = new Date(value)
  if (Number.isNaN(date.valueOf())) return value
  return date.toISOString().split("T")[0]
}

function formatDateTime(value?: string | null) {
  if (!value) return ""
  const date = new Date(value)
  if (Number.isNaN(date.valueOf())) return value
  return date.toLocaleString()
}
