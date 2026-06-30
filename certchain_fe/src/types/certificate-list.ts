export type IssuerRole = "STAFF" | "MANAGER"

export type CertificateStatus =
  | "DRAFT"
  | "PENDING_OCR"
  | "PENDING_APPROVAL"
  | "APPROVED"
  | "ISSUING"
  | "ISSUED"
  | "REVOKED"
  | "REJECTED"

export type BlockchainStatus = "NOT_SUBMITTED" | "PENDING" | "CONFIRMED" | "FAILED"

export interface CertificateListItem {
  id: string
  candidateName: string
  certificateName: string
  issuer: string
  status: CertificateStatus
  blockchainStatus: BlockchainStatus
  issueDate: string
}

export interface CertificateFilters {
  search: string
  status: "ALL" | CertificateStatus
  blockchainStatus: "ALL" | BlockchainStatus
  issueDate: string
}
