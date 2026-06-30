import { apiFetch } from "@/lib/api/client"
import type {
  CertificateRecord,
  CreateCertificatePayload,
  RevokeCertificatePayload,
  VerificationResult,
  VerifyCertificatePayload,
} from "@/types/certificate"
import type {
  BlockchainStatus,
  CertificateListItem,
  CertificateStatus as CertificateListStatus,
} from "@/types/certificate-list"

interface BackendCertificateListItem {
  id: string
  dbId: string
  candidateName: string
  certificateName: string
  issuer: string
  status: string
  blockchainStatus: string
  issueDate: string
}

interface BackendVerifyCertificate {
  id: string
  candidateName: string
  issuerName: string
  programName: string
  issuedAt: string
  status: string
  hash: string
  issuerWalletAddress?: string | null
  issuerSignature?: string | null
  signatureAlgorithm?: string | null
  signatureVerified?: boolean
}

interface BackendVerifyResponse {
  isValid: boolean
  checkedAt: string
  reason?: string
  certificate?: BackendVerifyCertificate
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

interface BackendCreatedCertificate {
  id: string
  certificateId: string
  candidateFullName: string
  certificateName: string
  issuerName: string
  issueDate: string
  status: string
}

export interface CreateCertificateDraftPayload {
  candidateFullName: string
  candidateCode?: string
  certificateName: string
  certificateCode?: string
  issuerName: string
  issueDate: string
  expiryDate?: string
  score?: string
  notes?: string
}

export interface CreateCertificateDraftResult {
  id: string
  certificateId: string
  status: string
}

export interface BulkImportCertificateResult {
  totalRows: number
  submitted: number
  failed: number
  results: Array<{
    rowNumber: number
    candidateName: string
    email?: string
    fileName?: string
    certificateId?: string
    status: "SUBMITTED" | "FAILED"
    error?: string
  }>
}

export interface CertificateTypeOption {
  certificateType: string
  displayName: string
  description: string
}

export interface OcrSuggestedField {
  value: string
  confidence: number
  source: string
}

export interface OcrPreviewResult {
  rawText: string
  normalizedText: string
  canonicalString: string
  hash: string
  confidenceScore: number
  certificateType?: string | null
  structuredData?: Record<string, unknown> | null
  suggestedFields: {
    candidateFullName?: OcrSuggestedField | null
    candidateCode?: OcrSuggestedField | null
    certificateName?: OcrSuggestedField | null
    certificateCode?: OcrSuggestedField | null
    issuerName?: OcrSuggestedField | null
    issueDate?: OcrSuggestedField | null
    expiryDate?: OcrSuggestedField | null
    score?: OcrSuggestedField | null
  }
  suggestedFieldsSource?: "gemini" | "rule_based" | string | null
  structuredFieldsError?: string | null
}

export interface FinalizeCertificateResult {
  id: string
  hashSha256: string
  txSignature: string
  canonicalData: string
  network?: string
  issuerWalletAddress?: string
  issuerConfigAddress?: string
  certificateRecordAddress?: string
  explorerUrl?: string
  issuerSignature?: string
  signaturePayload?: unknown
  signatureAlgorithm?: string
  publicVerifyToken?: string | null
  publicVerifyTokenStatus?: string | null
  delivery?: {
    emailSent: boolean
    studentEmail?: string
    issuedFileUrl?: string
    reason?: string
  }
}

export interface RevokeCertificateResult {
  message: string
  txSignature?: string
  explorerUrl?: string
}

export interface IssuerCertificateDetail {
  id: string
  dbId: string
  status: string
  certificateName: string
  certificateCode: string | null
  candidateFullName: string
  candidateId: string | null
  issuerOrganization: string
  issueDate: string
  expiryDate: string | null
  scoreOrGrade: string | null
  notes: string | null
  file: null | {
    kind: "pdf" | "image"
    filename: string
    url?: string
    fileType: string
    sizeBytes: number
    uploadedAt: string
    uploadedBy: string
  }
  ocr: null | {
    status: string
    confidence: number | null
    rawText: string | null
    extractedData: unknown
    reviewedData: unknown
    reviewedBy: string | null
    reviewedAt: string | null
  }
  blockchain: null | {
    network: "Solana Devnet" | "Solana Mainnet" | "Solana Testnet" | string
    issuerWallet: string | null
    txStatus: string
    txSignature: string | null
    canonicalData: string | null
    hashSha256: string | null
    issuerSignature: string | null
    signaturePayload: unknown
    signatureAlgorithm: string | null
    publicVerifyToken: string | null
    publicVerifyTokenStatus: string | null
    submittedAt: string | null
    confirmedAt: string | null
  }
  metadata: {
    createdBy: string
    createdAt: string
    lastUpdated: string
    approvedBy: string | null
    approvedAt: string | null
    rejectedBy: string | null
    rejectionReason: string | null
    revokedBy: string | null
    revokedAt: string | null
    revocationReason: string | null
  }
}

export interface OcrReviewPayload {
  candidateFullName: string
  candidateCode?: string
  certificateName: string
  certificateCode: string
  issuerName: string
  issueDate: string
  expiryDate?: string
  score?: string
  notes?: string
  reviewedText?: string
  canonicalString?: string
  hashSha256?: string
}

export async function getCertificates(): Promise<CertificateListItem[]> {
  const data = await apiFetch<BackendCertificateListItem[]>("/certificates")

  return data.map((item) => ({
    id: item.id,
    candidateName: item.candidateName,
    certificateName: item.certificateName,
    issuer: item.issuer,
    status: mapWorkflowStatus(item.status),
    blockchainStatus: mapBlockchainStatus(item.blockchainStatus),
    issueDate: item.issueDate,
  }))
}

export async function getCertificateTypes(): Promise<CertificateTypeOption[]> {
  return apiFetch<CertificateTypeOption[]>("/certificates/types")
}

export async function getIssuerCertificateDetail(
  certificateRef: string
): Promise<IssuerCertificateDetail> {
  return apiFetch<IssuerCertificateDetail>(
    `/certificates/${encodeURIComponent(certificateRef)}`
  )
}

export async function getCertificateById(
  certificateId: string
): Promise<CertificateRecord | undefined> {
  const response = await apiFetch<BackendVerifyResponse>(
    `/verify/${encodeURIComponent(certificateId)}`
  )

  if (!response.certificate) {
    return undefined
  }

  return mapVerifyCertificate(response.certificate)
}

export async function createCertificate(
  payload: CreateCertificatePayload
): Promise<CertificateRecord> {
  const created = await apiFetch<BackendCreatedCertificate>("/certificates", {
    method: "POST",
    body: JSON.stringify({
      candidateFullName: payload.candidateName,
      candidateCode: payload.certificateId ?? null,
      certificateName: payload.programName,
      certificateCode: payload.certificateId ?? null,
      issuerName: payload.issuerName,
      issueDate: payload.issuedAt,
      expiryDate: null,
      score: null,
      notes: null,
    }),
  })

  return {
    id: created.certificateId,
    candidateName: created.candidateFullName,
    issuerName: created.issuerName,
    programName: created.certificateName,
    issuedAt: created.issueDate,
    status: mapPublicStatus(created.status),
    hash: "",
  }
}

export async function createCertificateDraft(
  payload: CreateCertificateDraftPayload
): Promise<CreateCertificateDraftResult> {
  const created = await apiFetch<BackendCreatedCertificate>("/certificates", {
    method: "POST",
    body: JSON.stringify(payload),
  })

  return {
    id: created.id,
    certificateId: created.certificateId,
    status: created.status,
  }
}

export async function uploadCertificateFile(certificateRef: string, file: File) {
  const formData = new FormData()
  formData.append("file", file)

  return apiFetch(`/certificates/${encodeURIComponent(certificateRef)}/upload`, {
    method: "POST",
    body: formData,
  })
}

export async function bulkImportCertificateFolder(
  files: File[],
  certificateType?: string
): Promise<BulkImportCertificateResult> {
  const formData = new FormData()

  for (const file of files) {
    formData.append("files", file)
    formData.append("relativePaths", (file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name)
  }
  if (certificateType) {
    formData.append("certificateType", certificateType)
  }

  return apiFetch<BulkImportCertificateResult>("/certificates/bulk-import", {
    method: "POST",
    body: formData,
  })
}

export async function previewCertificateOcr(
  file: File,
  certificateType?: string
): Promise<OcrPreviewResult> {
  const formData = new FormData()
  formData.append("file", file)
  if (certificateType) {
    formData.append("certificateType", certificateType)
  }

  return apiFetch("/certificates/ocr-preview", {
    method: "POST",
    body: formData,
  })
}

export async function runCertificateOcr(certificateRef: string) {
  return apiFetch(`/certificates/${encodeURIComponent(certificateRef)}/ocr`, {
    method: "POST",
  })
}

export async function submitCertificateForApproval(certificateRef: string) {
  return apiFetch(`/certificates/${encodeURIComponent(certificateRef)}/submit`, {
    method: "POST",
  })
}

export async function saveCertificateOcrReview(
  certificateRef: string,
  payload: OcrReviewPayload
) {
  return apiFetch(`/certificates/${encodeURIComponent(certificateRef)}/ocr-review`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  })
}

export async function finalizeCertificate(id: string): Promise<FinalizeCertificateResult> {
  const result = await apiFetch<{
    id?: string
    hashSha256: string
    txSignature: string
    canonicalData: string
    network?: string
    issuerWalletAddress?: string
    issuerConfigAddress?: string
    certificateRecordAddress?: string
    explorerUrl?: string
    issuerSignature?: string
    signaturePayload?: unknown
    signatureAlgorithm?: string
    publicVerifyToken?: string | null
    publicVerifyTokenStatus?: string | null
    delivery?: FinalizeCertificateResult["delivery"]
  }>(`/certificates/${encodeURIComponent(id)}/finalize`, {
    method: "POST",
  })

  return {
    id: result.id ?? id,
    hashSha256: result.hashSha256,
    txSignature: result.txSignature,
    canonicalData: result.canonicalData,
    network: result.network,
    issuerWalletAddress: result.issuerWalletAddress,
    issuerConfigAddress: result.issuerConfigAddress,
    certificateRecordAddress: result.certificateRecordAddress,
    explorerUrl: result.explorerUrl,
    issuerSignature: result.issuerSignature,
    signaturePayload: result.signaturePayload,
    signatureAlgorithm: result.signatureAlgorithm,
    publicVerifyToken: result.publicVerifyToken,
    publicVerifyTokenStatus: result.publicVerifyTokenStatus,
    delivery: result.delivery,
  }
}

export async function regeneratePublicVerifyToken(
  id: string
): Promise<Pick<FinalizeCertificateResult, "id" | "publicVerifyToken" | "publicVerifyTokenStatus">> {
  const result = await apiFetch<{
    certificateId: string
    publicVerifyToken: string
    publicVerifyTokenStatus: string
  }>(`/certificates/${encodeURIComponent(id)}/public-verify-token/regenerate`, {
    method: "POST",
  })

  return {
    id: result.certificateId,
    publicVerifyToken: result.publicVerifyToken,
    publicVerifyTokenStatus: result.publicVerifyTokenStatus,
  }
}

export async function approveCertificate(id: string) {
  return apiFetch(`/certificates/${encodeURIComponent(id)}/approve`, {
    method: "POST",
  })
}

export async function rejectCertificate(id: string, reason: string) {
  return apiFetch(`/certificates/${encodeURIComponent(id)}/reject`, {
    method: "POST",
    body: JSON.stringify({ reason }),
  })
}

export async function deleteCertificate(id: string): Promise<{ message: string; certificateId: string }> {
  return apiFetch(`/certificates/${encodeURIComponent(id)}`, {
    method: "DELETE",
  })
}

export async function revokeCertificate(
  id: string,
  payload?: RevokeCertificatePayload
): Promise<RevokeCertificateResult> {
  return apiFetch<RevokeCertificateResult>(`/certificates/${encodeURIComponent(id)}/revoke`, {
    method: "POST",
    body: JSON.stringify({
      reason: payload?.reason ?? "Revoked by issuer.",
    }),
  })
}

export async function verifyCertificate(
  input: VerifyCertificatePayload
): Promise<VerificationResult> {
  if (!input.certificateId && !input.hash) {
    throw new Error("Please provide certificateId or hash for verification.")
  }

  const response = input.certificateId
    ? await apiFetch<BackendVerifyResponse>(
        `/verify/${encodeURIComponent(input.certificateId)}`
      )
    : await apiFetch<BackendVerifyResponse>("/verify/hash", {
        method: "POST",
        body: JSON.stringify({ hash: input.hash }),
      })

  return {
    isValid: response.isValid,
    checkedAt: response.checkedAt,
    reason: response.reason,
    ai: response.ai,
    qr: response.qr,
    certificate: response.certificate
      ? mapVerifyCertificate(response.certificate)
      : undefined,
  }
}

export async function verifyCertificateFile(file: File): Promise<VerificationResult> {
  const formData = new FormData()
  formData.append("file", file)

  const response = await apiFetch<BackendVerifyResponse>("/verify/upload", {
    method: "POST",
    body: formData,
  })

  return {
    isValid: response.isValid,
    checkedAt: response.checkedAt,
    reason: response.reason,
    ai: response.ai,
    qr: response.qr,
    certificate: response.certificate
      ? mapVerifyCertificate(response.certificate)
      : undefined,
  }
}

function mapVerifyCertificate(certificate: BackendVerifyCertificate): CertificateRecord {
  return {
    id: certificate.id,
    candidateName: certificate.candidateName,
    issuerName: certificate.issuerName,
    programName: certificate.programName,
    issuedAt: certificate.issuedAt,
    status: mapPublicStatus(certificate.status),
    hash: certificate.hash ?? "",
    issuerWalletAddress: certificate.issuerWalletAddress ?? null,
    issuerSignature: certificate.issuerSignature ?? null,
    signatureAlgorithm: certificate.signatureAlgorithm ?? null,
    signatureVerified: certificate.signatureVerified ?? false,
  }
}

function mapPublicStatus(status: string): CertificateRecord["status"] {
  if (status === "ISSUED") return "ISSUED"
  if (status === "REVOKED") return "REVOKED"
  return "PENDING_REVIEW"
}

function mapWorkflowStatus(status: string): CertificateListStatus {
  if (status === "PENDING_OCR_REVIEW") return "PENDING_OCR"
  return status as CertificateListStatus
}

function mapBlockchainStatus(status: string): BlockchainStatus {
  if (status === "PENDING" || status === "CONFIRMED" || status === "FAILED") {
    return status
  }
  return "NOT_SUBMITTED"
}
