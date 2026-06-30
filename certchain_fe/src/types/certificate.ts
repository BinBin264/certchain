export type CertificateStatus = "ISSUED" | "PENDING_REVIEW" | "REVOKED"

export interface CertificateRecord {
  id: string
  candidateName: string
  issuerName: string
  programName: string
  issuedAt: string
  status: CertificateStatus
  hash: string
  issuerWalletAddress?: string | null
  issuerSignature?: string | null
  signatureAlgorithm?: string | null
  signatureVerified?: boolean
}

export interface VerificationResult {
  isValid: boolean
  checkedAt: string
  certificate?: CertificateRecord
  reason?: string
  ai?: {
    fileType: "image" | "pdf"
    hash: string
    canonicalString: string
    normalizedText: string
    ocrText: string
    itemCount: number
  }
  qr?: {
    detected: boolean
    validPayload: boolean
    reason?: string
    certificateId?: string
    hash?: string
    issuerWallet?: string
    signatureAlgorithm?: string
  }
}

/**
 * Dùng cho form tạo chứng chỉ mới.
 * Mục tiêu: FE gửi đúng shape request lên API.
 */
export interface CreateCertificatePayload {
  candidateName: string
  issuerName: string
  programName: string
  issuedAt: string
  certificateId?: string
}

/**
 * Dùng cho action revoke.
 * Có thể thêm field khác khi BE mở rộng (vd: actorId, revokeType).
 */
export interface RevokeCertificatePayload {
  reason?: string
}

/**
 * Dùng cho action verify.
 * Hỗ trợ 2 mode: theo ID hoặc theo hash.
 */
export interface VerifyCertificatePayload {
  certificateId?: string
  hash?: string
}
