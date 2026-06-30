export type DashboardRole = "STAFF" | "MANAGER"

export type CertificateWorkflowStatus =
  | "DRAFT"
  | "PENDING_OCR"
  | "PENDING_APPROVAL"
  | "APPROVED"
  | "ISSUING"
  | "ISSUED"
  | "REVOKED"
  | "REJECTED"

export type BlockchainTxStatus = "NOT_SUBMITTED" | "CONFIRMED" | "PENDING" | "FAILED"

export interface DashboardNavItem {
  label: string
  href: string
  roles: DashboardRole[]
}

export interface DashboardStat {
  label: string
  value: number
  delta?: string
  accent?: "navy" | "red" | "green" | "gray"
}

export interface DashboardQuickAction {
  label: string
  description: string
  href: string
  roles: DashboardRole[]
}

export interface DashboardCertificateRow {
  id: string
  candidateName: string
  certificateName: string
  status: CertificateWorkflowStatus
  issuedDate: string
  blockchainStatus: BlockchainTxStatus
}

export interface ApprovalQueueItem {
  id: string
  candidateName: string
  submittedBy: string
  submittedTime: string
}

export interface BlockchainActivityItem {
  certificateId: string
  txHash: string
  status: BlockchainTxStatus
  timestamp: string
}

export interface VerificationAnalytics {
  totalRequests: number
  validVerifications: number
  invalidOrMismatch: number
  revokedChecks: number
}

export interface IssuerDashboardData {
  organizationName: string
  role: DashboardRole
  stats: DashboardStat[]
  quickActions: DashboardQuickAction[]
  recentCertificates: DashboardCertificateRow[]
  approvalQueue: ApprovalQueueItem[]
  blockchainActivities: BlockchainActivityItem[]
  verificationAnalytics: VerificationAnalytics
}
