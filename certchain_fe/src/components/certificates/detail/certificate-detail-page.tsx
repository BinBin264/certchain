"use client"

import { useEffect, useMemo, useState } from "react"
import { useRouter } from "next/navigation"
import { useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"
import {
  AlertTriangle,
  CheckCircle2,
  ChevronRight,
  Copy,
  Download,
  ExternalLink,
  FileText,
  Pencil,
  ShieldCheck,
  ThumbsDown,
  ThumbsUp,
  Trash2,
} from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { certificateQueryKeys } from "@/hooks/query"
import { Textarea } from "@/components/ui/textarea"
import { useQueryCertificateDetail } from "@/hooks/query/useQueryCertificateDetail"
import {
  approveCertificate,
  deleteCertificate,
  revokeCertificate,
  type IssuerCertificateDetail,
} from "@/lib/api/certificates"
import { getAuthSession } from "@/lib/auth/session"
import { notifyError, notifySuccess } from "@/lib/notify"
import { cn } from "@/lib/utils"

type Role = "STAFF" | "MANAGER"

type CertificateStatus =
  | "DRAFT"
  | "PENDING_OCR"
  | "PENDING_APPROVAL"
  | "APPROVED"
  | "ISSUING"
  | "ISSUED"
  | "REVOKED"
  | "REJECTED"
  | "FAILED"

type TxStatus = "NOT_SUBMITTED" | "PENDING" | "CONFIRMED" | "FAILED"

type FileKind = "pdf" | "image"

type CertificateDetail = {
  id: string
  status: CertificateStatus
  certificateName: string
  certificateCode: string
  candidateFullName: string
  candidateId: string
  issuerOrganization: string
  issueDate: string
  expiryDate: string
  scoreOrGrade: string
  notes: string

  file: null | {
    kind: FileKind
    filename: string
    url?: string
    fileType: string
    sizeBytes: number
    uploadedAt: string
    uploadedBy: string
  }

  ocr: {
    status: "NOT_RUN" | "PROCESSED" | "REVIEWED" | "FAILED"
    confidence: number
    extractedFieldCount: number
    reviewedBy: string
    reviewedAt: string
    hasLowConfidenceWarning: boolean
  }

  canonicalString: string
  sha256Hash: string

  blockchain: {
    network: "Solana Devnet" | "Solana Mainnet" | string
    issuerWallet: string
    txStatus: TxStatus
    txSignature: string
    issuerSignature: string
    signaturePayload: unknown
    signatureAlgorithm: string
    publicVerifyToken: string
    publicVerifyTokenStatus: string
    blockTime: string
  }

  public: {
    url: string
  }

  timeline: Array<{ title: string; time: string; actor: string; note?: string }>

  metadata: {
    createdBy: string
    createdAt: string
    lastUpdated: string
    approvedBy?: string
    approvedAt?: string
    revokedBy?: string
    revokedAt?: string
    rejectionReason?: string
    revocationReason?: string
  }
}

const statusConfig: Record<
  CertificateStatus,
  { label: string; tone: "neutral" | "warning" | "success" | "danger"; className?: string }
> = {
  DRAFT: { label: "Draft", tone: "neutral", className: "bg-slate-100 text-slate-700" },
  PENDING_OCR: { label: "Pending OCR", tone: "warning" },
  PENDING_APPROVAL: { label: "Pending Approval", tone: "warning" },
  APPROVED: { label: "Approved", tone: "success" },
  ISSUING: { label: "Issuing", tone: "warning" },
  ISSUED: { label: "Issued", tone: "success" },
  REVOKED: { label: "Revoked", tone: "danger" },
  REJECTED: { label: "Rejected", tone: "danger" },
  FAILED: { label: "Failed", tone: "danger" },
}

function formatBytes(bytes: number) {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B"
  const units = ["B", "KB", "MB", "GB"]
  const idx = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)))
  const value = bytes / 1024 ** idx
  return `${value.toFixed(value >= 10 || idx === 0 ? 0 : 1)} ${units[idx]}`
}

function canonicalize(detail: Omit<CertificateDetail, "canonicalString">) {
  const norm = (v: string) => v.trim().toLowerCase().replace(/\s+/g, " ")
  return [
    `issuer_name=${norm(detail.issuerOrganization)}`,
    `candidate_full_name=${norm(detail.candidateFullName)}`,
    `candidate_id=${norm(detail.candidateId)}`,
    `certificate_name=${norm(detail.certificateName)}`,
    `certificate_code=${detail.certificateCode.trim()}`,
    `issue_date=${detail.issueDate.trim()}`,
  ]
    .filter((p) => !p.endsWith("="))
    .join("|")
}

function mapCertificateStatus(status: string): CertificateStatus {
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
  return "FAILED"
}

function mapTxStatus(status?: string | null): TxStatus {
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

function solanaExplorerTxUrl(signature: string, network: string) {
  if (!signature) return ""
  const normalizedNetwork = network.toLowerCase()
  const cluster =
    normalizedNetwork.includes("devnet")
      ? "devnet"
      : normalizedNetwork.includes("testnet")
        ? "testnet"
        : "mainnet-beta"
  return `https://explorer.solana.com/tx/${encodeURIComponent(signature)}?cluster=${cluster}`
}

function parseNotesJson(notes: string): Record<string, unknown> {
  if (!notes.trim()) return {}
  try {
    const parsed = JSON.parse(notes) as unknown
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed as Record<string, unknown> : {}
  } catch {
    return {}
  }
}

function readNoteString(notes: Record<string, unknown>, key: string) {
  const value = notes[key]
  if (value === null || value === undefined) return ""
  return String(value).trim()
}

function readNoteNumber(notes: Record<string, unknown>, key: string) {
  const value = notes[key]
  if (value === null || value === undefined || value === "") return ""
  const parsed = Number(value)
  return Number.isFinite(parsed) ? String(parsed) : String(value)
}

function formatToeicAbilities(value: unknown, title: string) {
  if (!Array.isArray(value) || value.length === 0) return ""
  const rows = value
    .map((item) => {
      if (!item || typeof item !== "object" || Array.isArray(item)) return ""
      const record = item as Record<string, unknown>
      const ability = String(record.ability ?? "").trim()
      const percent = record.percent_correct ?? record.percentCorrect ?? record.percent
      const percentText = percent === null || percent === undefined || percent === "" ? "" : `${percent}%`
      if (!ability && !percentText) return ""
      return `- ${ability || "Ability"}${percentText ? `: ${percentText}` : ""}`
    })
    .filter(Boolean)

  return rows.length ? `${title}\n${rows.join("\n")}` : ""
}

function formatSummaryNotes(rawNotes: string) {
  const notes = parseNotesJson(rawNotes)
  if (!Object.keys(notes).length) return rawNotes || "—"

  const certificateType = readNoteString(notes, "certificate_type").toUpperCase()
  const toeicAbilities =
    notes.toeic_abilities && typeof notes.toeic_abilities === "object" && !Array.isArray(notes.toeic_abilities)
      ? notes.toeic_abilities as Record<string, unknown>
      : {}

  if (certificateType === "TOEIC") {
    return [
      readNoteString(notes, "issuing_organization")
        ? `Issuing organization: ${readNoteString(notes, "issuing_organization")}`
        : "",
      formatToeicAbilities(toeicAbilities.listening, "Listening - Percent Correct of Abilities Measured"),
      formatToeicAbilities(toeicAbilities.reading, "Reading - Percent Correct of Abilities Measured"),
    ]
      .filter(Boolean)
      .join("\n\n") || "—"
  }

  return rawNotes || "—"
}

function countExtractedFields(value: unknown) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return 0
  return Object.keys(value).length
}

function mapOcrStatus(api: IssuerCertificateDetail["ocr"]): CertificateDetail["ocr"] {
  if (!api) {
    return {
      status: "NOT_RUN",
      confidence: 0,
      extractedFieldCount: 0,
      reviewedBy: "",
      reviewedAt: "",
      hasLowConfidenceWarning: false,
    }
  }

  const confidence = api.confidence ?? 0
  return {
    status: api.reviewedAt ? "REVIEWED" : api.status === "FAILED" ? "FAILED" : "PROCESSED",
    confidence,
    extractedFieldCount: countExtractedFields(api.extractedData),
    reviewedBy: api.reviewedBy ?? "",
    reviewedAt: formatDateTime(api.reviewedAt),
    hasLowConfidenceWarning: confidence > 0 && confidence < 0.8,
  }
}

function publicCertificateUrl(_certificateId: string) {
  const origin = typeof window === "undefined" ? "http://localhost:3000" : window.location.origin
  return `${origin}/verify`
}

function normalizePublicTokenStatus(value?: string | null) {
  if (!value) return ""
  if (value === "REVOKED") return "REVOKED"
  return "ACTIVE"
}

function mapApiDetail(api: IssuerCertificateDetail): CertificateDetail {
  const base: Omit<CertificateDetail, "canonicalString"> = {
    id: api.id,
    status: mapCertificateStatus(api.status),
    certificateName: api.certificateName,
    certificateCode: api.certificateCode ?? "",
    candidateFullName: api.candidateFullName,
    candidateId: api.candidateId ?? "",
    issuerOrganization: api.issuerOrganization,
    issueDate: formatDate(api.issueDate),
    expiryDate: formatDate(api.expiryDate),
    scoreOrGrade: api.scoreOrGrade ?? "",
    notes: api.notes ?? "",
    file: api.file,
    ocr: mapOcrStatus(api.ocr),
    sha256Hash: api.blockchain?.hashSha256 ?? "",
    blockchain: {
      network: api.blockchain?.network ?? "Solana Devnet",
      issuerWallet: api.blockchain?.issuerWallet ?? "",
      txStatus: mapTxStatus(api.blockchain?.txStatus),
      txSignature: api.blockchain?.txSignature ?? "",
      issuerSignature: api.blockchain?.issuerSignature ?? "",
      signaturePayload: api.blockchain?.signaturePayload ?? null,
      signatureAlgorithm: api.blockchain?.signatureAlgorithm ?? "",
      publicVerifyToken: api.blockchain?.publicVerifyToken ?? "",
      publicVerifyTokenStatus: normalizePublicTokenStatus(api.blockchain?.publicVerifyTokenStatus),
      blockTime: formatDateTime(api.blockchain?.confirmedAt ?? api.blockchain?.submittedAt),
    },
    public: {
      url: publicCertificateUrl(api.id),
    },
    timeline: [
      { title: "Certificate created", time: formatDateTime(api.metadata.createdAt), actor: api.metadata.createdBy },
      ...(api.file
        ? [{ title: "File uploaded", time: formatDateTime(api.file.uploadedAt), actor: api.file.uploadedBy }]
        : []),
      ...(api.ocr
        ? [{ title: "OCR processed", time: formatDateTime(api.ocr.reviewedAt), actor: api.ocr.reviewedBy ?? "system" }]
        : []),
      ...(api.metadata.approvedAt
        ? [{ title: "Approved", time: formatDateTime(api.metadata.approvedAt), actor: api.metadata.approvedBy ?? "manager" }]
        : []),
      ...(api.blockchain?.confirmedAt
        ? [{ title: "Blockchain confirmed", time: formatDateTime(api.blockchain.confirmedAt), actor: "issuer wallet" }]
        : []),
      ...(api.metadata.revokedAt
        ? [{ title: "Revoked", time: formatDateTime(api.metadata.revokedAt), actor: api.metadata.revokedBy ?? "manager", note: api.metadata.revocationReason ?? undefined }]
        : []),
    ].filter((item) => item.time),
    metadata: {
      createdBy: api.metadata.createdBy,
      createdAt: formatDateTime(api.metadata.createdAt),
      lastUpdated: formatDateTime(api.metadata.lastUpdated),
      approvedBy: api.metadata.approvedBy ?? undefined,
      approvedAt: formatDateTime(api.metadata.approvedAt),
      revokedBy: api.metadata.revokedBy ?? undefined,
      revokedAt: formatDateTime(api.metadata.revokedAt),
      rejectionReason: api.metadata.rejectionReason ?? undefined,
      revocationReason: api.metadata.revocationReason ?? undefined,
    },
  }

  return {
    ...base,
    canonicalString: api.blockchain?.canonicalData ?? canonicalize(base),
  }
}

export function CertificateDetailPage({ certificateId }: { certificateId: string }) {
  const router = useRouter()
  const queryClient = useQueryClient()

  const [role, setRole] = useState<Role>("MANAGER")
  const [isDeleting, setIsDeleting] = useState(false)
  const [isRevoking, setIsRevoking] = useState(false)
  const [isRevokeDialogOpen, setIsRevokeDialogOpen] = useState(false)
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false)
  const [revokeReason, setRevokeReason] = useState("")

  useEffect(() => {
    setRole(getAuthSession()?.user.role === "ISSUER_STAFF" ? "STAFF" : "MANAGER")
  }, [])

  const {
    data: apiDetail,
    isLoading,
    isError,
    error,
  } = useQueryCertificateDetail(certificateId)

  useEffect(() => {
    if (!isError || apiDetail) return
    notifyError(error, "Failed to load certificate detail.")
  }, [apiDetail, error, isError])

  const detail = useMemo(
    () => (apiDetail ? mapApiDetail(apiDetail) : null),
    [apiDetail]
  )

  if (isLoading) {
    return (
      <Card className="border-slate-200 bg-white shadow-sm">
        <CardContent className="p-6 text-sm text-slate-600">Loading certificate detail...</CardContent>
      </Card>
    )
  }

  if (!detail) {
    return (
      <Card className="border-slate-200 bg-white shadow-sm">
        <CardContent className="p-6 text-center">
          <p className="text-sm font-semibold text-slate-700">Certificate not found</p>
          <p className="mt-1 text-xs text-slate-500">
            {isError && error instanceof Error ? error.message : "Return to the certificates list."}
          </p>
          <div className="mt-4">
            <Button
              type="button"
              className="h-10 rounded-xl bg-emerald-600 text-white hover:bg-emerald-700"
              onClick={() => router.push("/dashboard/certificates")}
            >
              Back to Certificates
            </Button>
          </div>
        </CardContent>
      </Card>
    )
  }

  const statusBadge = statusConfig[detail.status]

  const statusBanner = (() => {
    switch (detail.status) {
      case "DRAFT":
        return { tone: "warning" as const, message: "This certificate is still in draft state." }
      case "PENDING_APPROVAL":
        return { tone: "warning" as const, message: "This certificate is waiting for manager approval." }
      case "ISSUING":
        return { tone: "warning" as const, message: "Blockchain issuance is in progress." }
      case "REVOKED":
        return { tone: "danger" as const, message: "This certificate has been revoked." }
      case "FAILED":
        return { tone: "danger" as const, message: "Blockchain issuance failed. Retry is required." }
      default:
        return null
    }
  })()

  const isManager = role === "MANAGER"
  const canDelete =
    role === "STAFF" &&
    ["DRAFT", "PENDING_OCR", "PENDING_APPROVAL", "REJECTED"].includes(detail.status) &&
    !detail.blockchain.txSignature &&
    (detail.blockchain.txStatus === "NOT_SUBMITTED" || detail.blockchain.txStatus === "FAILED")
  const canEditOcrData =
    role === "STAFF" &&
    ["DRAFT", "PENDING_OCR", "PENDING_APPROVAL", "REJECTED"].includes(detail.status) &&
    !detail.blockchain.txSignature

  const refresh = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: certificateQueryKeys.list() }),
      queryClient.invalidateQueries({ queryKey: certificateQueryKeys.detail(certificateId) }),
      queryClient.invalidateQueries({ queryKey: ["dashboard-summary"] }),
    ])
  }

  const handleApprove = async () => {
    try {
      await approveCertificate(detail.id)
      notifySuccess("Certificate approved")
      await refresh()
    } catch (error) {
      notifyError(error, "Approval failed.")
    }
  }

  const handleRevoke = async () => {
    const reason = revokeReason.trim()
    if (!reason) {
      notifyError(new Error("Revocation reason is required."))
      return
    }

    try {
      setIsRevoking(true)
      const result = await revokeCertificate(detail.id, { reason })
      if (result.explorerUrl) {
        toast.success("Certificate revoked", {
          description: "Revoke transaction submitted on Solana.",
          action: {
            label: "View Explorer",
            onClick: () => window.open(result.explorerUrl, "_blank", "noopener,noreferrer"),
          },
        })
      } else {
        notifySuccess("Certificate revoked")
      }
      setIsRevokeDialogOpen(false)
      setRevokeReason("")
      await refresh()
    } catch (error) {
      notifyError(error, "Revoke failed.")
    } finally {
      setIsRevoking(false)
    }
  }

  const handleDelete = async () => {
    try {
      setIsDeleting(true)
      await deleteCertificate(detail.id)
      setIsDeleteDialogOpen(false)
      notifySuccess("Certificate deleted")
      router.replace("/dashboard/certificates")
      void refresh()
    } catch (error) {
      notifyError(error, "Delete certificate failed.")
    } finally {
      setIsDeleting(false)
    }
  }

  const copyText = async (value: string) => {
    try {
      await navigator.clipboard.writeText(value)
    } catch {
      notifyError(new Error("Copy failed."))
    }
  }

  return (
    <div className="space-y-5">
      <HeaderSection certificateId={detail.id} status={detail.status} />

      {statusBanner ? <StatusBanner tone={statusBanner.tone} message={statusBanner.message} /> : null}

      <DetailActionBar
        role={role}
        status={detail.status}
        certificateId={detail.id}
        hasFile={Boolean(detail.file)}
        explorerUrl={solanaExplorerTxUrl(detail.blockchain.txSignature, detail.blockchain.network)}
        onDownload={() => {
          const fileUrl = detail.file?.url
          if (!fileUrl) return
          const resolvedUrl = fileUrl.startsWith("http")
            ? fileUrl
            : `${process.env.NEXT_PUBLIC_API_BASE_URL?.replace(/\/$/, "") ?? "http://localhost:4000"}${fileUrl}`
          window.open(resolvedUrl, "_blank", "noopener,noreferrer")
        }}
        onApprove={() => void handleApprove()}
        onRevoke={() => setIsRevokeDialogOpen(true)}
        onDelete={() => setIsDeleteDialogOpen(true)}
        canEditOcrData={canEditOcrData}
        canDelete={canDelete}
        isDeleting={isDeleting}
      />

      <RevokeCertificateDialog
        open={isRevokeDialogOpen}
        certificateId={detail.id}
        reason={revokeReason}
        isSubmitting={isRevoking}
        onReasonChange={setRevokeReason}
        onCancel={() => {
          if (isRevoking) return
          setIsRevokeDialogOpen(false)
          setRevokeReason("")
        }}
        onConfirm={() => void handleRevoke()}
      />

      <DeleteCertificateDialog
        open={isDeleteDialogOpen}
        certificateId={detail.id}
        isSubmitting={isDeleting}
        onCancel={() => {
          if (isDeleting) return
          setIsDeleteDialogOpen(false)
        }}
        onConfirm={() => void handleDelete()}
      />

      {isLoading ? (
        <LoadingSkeleton />
      ) : (
        <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_360px]">
          <div className="space-y-4">
            <CertificateSummaryCard detail={detail} />
            <FilePreviewCard file={detail.file} />
            <OCRSummaryCard ocr={detail.ocr} />
            <CanonicalDataCard canonical={detail.canonicalString} onCopy={() => void copyText(detail.canonicalString)} />
            <ActivityTimelineCard items={detail.timeline} />
          </div>

          <div className="space-y-4">
            <MetadataSideCard metadata={detail.metadata} />
          </div>
        </div>
      )}
    </div>
  )
}

function HeaderSection({ certificateId, status }: { certificateId: string; status: CertificateStatus }) {
  const router = useRouter()
  const badge = statusConfig[status]
  return (
    <section className="space-y-2">
      <nav className="flex flex-wrap items-center gap-1 text-sm text-slate-500">
        <button
          type="button"
          onClick={() => router.push("/dashboard")}
          className="font-semibold text-[#123B84] hover:text-[#0F2D65]"
        >
          Dashboard
        </button>
        <ChevronRight size={14} />
        <button
          type="button"
          onClick={() => router.push("/dashboard/certificates")}
          className="font-semibold text-[#123B84] hover:text-[#0F2D65]"
        >
          Certificates
        </button>
        <ChevronRight size={14} />
        <span className="text-slate-700">Certificate Detail</span>
      </nav>

      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-semibold text-[#0F2D65] sm:text-3xl">Certificate Detail</h1>
          <p className="mt-1 text-sm text-slate-500">
            View complete certificate information, blockchain status, and public verification details.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Badge className="rounded-lg bg-slate-100 text-slate-700" tone="neutral">
            ID: {certificateId}
          </Badge>
          <Badge
            tone={
              badge.tone === "danger"
                ? "danger"
                : badge.tone === "warning"
                  ? "warning"
                  : badge.tone === "success"
                    ? "success"
                    : "neutral"
            }
            className={cn("rounded-lg", badge.className)}
          >
            {badge.label}
          </Badge>
          <div className="inline-flex items-center gap-2 rounded-2xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-600 shadow-sm">
            <ShieldCheck size={16} className="text-emerald-600" />
            <span className="font-semibold text-slate-700">Issuer Workspace</span>
          </div>
        </div>
      </div>
    </section>
  )
}

export function DetailActionBar({
  role,
  status,
  certificateId,
  hasFile,
  explorerUrl,
  canDelete,
  canEditOcrData,
  isDeleting,
  onApprove,
  onRevoke,
  onDelete,
  onDownload,
}: {
  role: Role
  status: CertificateStatus
  certificateId: string
  hasFile: boolean
  explorerUrl: string
  canDelete: boolean
  canEditOcrData: boolean
  isDeleting: boolean
  onApprove: () => void
  onRevoke: () => void
  onDelete: () => void
  onDownload: () => void
}) {
  const router = useRouter()
  const isManager = role === "MANAGER"
  const canApprove = isManager && status === "PENDING_APPROVAL"
  const canFinalize = isManager && (status === "APPROVED" || status === "ISSUING" || status === "FAILED")
  const canRevoke = isManager && status === "ISSUED"

  return (
    <Card className="border-slate-200 bg-white shadow-sm">
      <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4">
        <div className="flex flex-wrap items-center gap-2">
          {isManager ? (
            <>
              <Button
                type="button"
                className={cn(
                  "h-10 rounded-xl bg-emerald-600 text-white hover:bg-emerald-700",
                  !canApprove ? "opacity-60 hover:bg-emerald-600" : null
                )}
                onClick={onApprove}
                disabled={!canApprove}
              >
                <ThumbsUp size={16} className="mr-2" />
                Approve
              </Button>

              <Button
                type="button"
                variant="outline"
                className={cn(
                  "h-10 rounded-xl border-slate-200 text-slate-700 hover:bg-slate-50",
                  !canFinalize ? "opacity-60" : null
                )}
                onClick={() => router.push(`/dashboard/certificates/${certificateId}/finalize`)}
                disabled={!canFinalize}
              >
                Finalize Blockchain
              </Button>

              <Button
                type="button"
                variant="outline"
                className={cn(
                  "h-10 rounded-xl border-red-200 text-red-700 hover:bg-red-50",
                  !canRevoke ? "opacity-60" : null
                )}
                onClick={onRevoke}
                disabled={!canRevoke}
              >
                <ThumbsDown size={16} className="mr-2" />
                Revoke Certificate
              </Button>

              {explorerUrl ? (
                <Button
                  type="button"
                  variant="outline"
                  className="h-10 rounded-xl border-red-200 text-red-700 hover:bg-red-50"
                  onClick={() => window.open(explorerUrl, "_blank", "noopener,noreferrer")}
                >
                  <ExternalLink size={16} className="mr-2" />
                  View Explorer
                </Button>
              ) : null}
            </>
          ) : null}
        </div>

          {!isManager ? (
            <>
              <Button
                type="button"
                variant="outline"
                className={cn(
                  "h-10 rounded-xl border-sky-200 text-[#123B84] hover:bg-sky-50",
                  !canEditOcrData ? "opacity-60" : null
                )}
                onClick={() => router.push(`/dashboard/certificates/${certificateId}/review`)}
                disabled={!canEditOcrData}
              >
                <Pencil size={16} className="mr-2" />
                Edit OCR Data
              </Button>

              <Button
                type="button"
                variant="outline"
                className={cn(
                  "h-10 rounded-xl border-rose-200 text-rose-700 hover:bg-rose-50",
                  !canDelete ? "opacity-60" : null
                )}
                onClick={onDelete}
                disabled={!canDelete || isDeleting}
              >
                <Trash2 size={16} className="mr-2" />
                {isDeleting ? "Deleting..." : "Delete Certificate"}
              </Button>
            </>
          ) : null}

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            className={cn("h-10 rounded-xl border-slate-200 text-slate-700 hover:bg-slate-50", !hasFile ? "opacity-60" : null)}
            onClick={onDownload}
            disabled={!hasFile}
          >
            <Download size={16} className="mr-2" />
            Download File
          </Button>
        </div>
      </CardContent>
    </Card>
  )
}

function RevokeCertificateDialog({
  open,
  certificateId,
  reason,
  isSubmitting,
  onReasonChange,
  onCancel,
  onConfirm,
}: {
  open: boolean
  certificateId: string
  reason: string
  isSubmitting: boolean
  onReasonChange: (value: string) => void
  onCancel: () => void
  onConfirm: () => void
}) {
  if (!open) return null

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 px-4 py-6 backdrop-blur-sm">
      <div className="w-full max-w-lg rounded-2xl border border-red-100 bg-white shadow-2xl">
        <div className="flex items-start gap-3 border-b border-slate-100 px-5 py-4">
          <div className="grid size-10 shrink-0 place-items-center rounded-2xl bg-red-50 text-red-600">
            <AlertTriangle size={20} />
          </div>
          <div>
            <h2 className="text-lg font-semibold text-slate-950">Revoke certificate</h2>
            <p className="mt-1 text-sm text-slate-500">
              This will mark {certificateId} as revoked and submit the revoke transaction to Solana.
            </p>
          </div>
        </div>

        <div className="space-y-3 px-5 py-4">
          <label className="text-sm font-semibold text-slate-800" htmlFor="revocation-reason">
            Revocation reason
          </label>
          <Textarea
            id="revocation-reason"
            value={reason}
            onChange={(event) => onReasonChange(event.target.value)}
            placeholder="Example: Certificate was issued with incorrect candidate information."
            className="min-h-28 resize-none"
            disabled={isSubmitting}
          />
          <p className="text-xs text-slate-500">
            The reason is stored in the certificate audit data and shown in the certificate detail.
          </p>
        </div>

        <div className="flex flex-wrap justify-end gap-2 border-t border-slate-100 px-5 py-4">
          <Button type="button" variant="outline" onClick={onCancel} disabled={isSubmitting}>
            Cancel
          </Button>
          <Button
            type="button"
            onClick={onConfirm}
            disabled={isSubmitting || !reason.trim()}
            className="bg-red-600 text-white hover:bg-red-700"
          >
            {isSubmitting ? "Revoking..." : "Revoke Certificate"}
          </Button>
        </div>
      </div>
    </div>
  )
}

function DeleteCertificateDialog({
  open,
  certificateId,
  isSubmitting,
  onCancel,
  onConfirm,
}: {
  open: boolean
  certificateId: string
  isSubmitting: boolean
  onCancel: () => void
  onConfirm: () => void
}) {
  if (!open) return null

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 px-4 py-6 backdrop-blur-sm">
      <div className="w-full max-w-lg rounded-2xl border border-rose-100 bg-white shadow-2xl">
        <div className="flex items-start gap-3 border-b border-slate-100 px-5 py-4">
          <div className="grid size-10 shrink-0 place-items-center rounded-2xl bg-rose-50 text-rose-600">
            <Trash2 size={18} />
          </div>
          <div>
            <h2 className="text-lg font-semibold text-slate-950">Delete certificate</h2>
            <p className="mt-1 text-sm text-slate-500">
              Delete {certificateId}? This removes the draft record and uploaded file. This cannot be undone.
            </p>
          </div>
        </div>

        <div className="px-5 py-4">
          <div className="rounded-xl border border-rose-100 bg-rose-50 px-3 py-3 text-sm text-rose-700">
            Only pre-chain certificates should be deleted. Issued records should be revoked instead of deleted.
          </div>
        </div>

        <div className="flex flex-wrap justify-end gap-2 border-t border-slate-100 px-5 py-4">
          <Button type="button" variant="outline" onClick={onCancel} disabled={isSubmitting}>
            Cancel
          </Button>
          <Button
            type="button"
            onClick={onConfirm}
            disabled={isSubmitting}
            className="bg-rose-600 text-white hover:bg-rose-700"
          >
            {isSubmitting ? "Deleting..." : "Delete Certificate"}
          </Button>
        </div>
      </div>
    </div>
  )
}

export function CertificateSummaryCard({ detail }: { detail: CertificateDetail }) {
  const notes = parseNotesJson(detail.notes)
  const certificateType = readNoteString(notes, "certificate_type").toUpperCase()
  const isToeic = certificateType === "TOEIC"
  const rows: Array<{ label: string; value: string; mono?: boolean }> = [
    { label: "Certificate ID", value: detail.id, mono: true },
    { label: "Certificate Name", value: detail.certificateName },
    ...(isToeic ? [] : [{ label: "Certificate Code", value: detail.certificateCode, mono: true }]),
    { label: "Candidate Full Name", value: detail.candidateFullName },
    { label: "Candidate ID / Student Code", value: detail.candidateId, mono: true },
    { label: "Issuer Organization", value: detail.issuerOrganization },
    { label: "Issue Date", value: detail.issueDate, mono: true },
    { label: "Expiry Date", value: detail.expiryDate || "—", mono: true },
    { label: "Score / Grade", value: detail.scoreOrGrade || "—", mono: true },
    { label: "Notes", value: detail.notes || "—" },
  ]

  if (isToeic) {
    const scoreIndex = rows.findIndex((row) => row.label === "Score / Grade")
    if (scoreIndex >= 0) {
      rows.splice(
        scoreIndex,
        2,
        { label: "Listening Score", value: readNoteNumber(notes, "listening_score") || "—", mono: true },
        { label: "Reading Score", value: readNoteNumber(notes, "reading_score") || "—", mono: true },
        { label: "Total Score", value: detail.scoreOrGrade || readNoteNumber(notes, "total_score") || "—", mono: true },
        { label: "Notes", value: formatSummaryNotes(detail.notes) },
      )
    }
  }

  return (
    <Card className="border-slate-200 bg-white shadow-sm">
      <CardHeader className="space-y-1.5">
        <CardTitle className="text-base text-slate-900">Certificate summary</CardTitle>
        <CardDescription className="text-xs text-slate-500">Complete issuer-side certificate details.</CardDescription>
      </CardHeader>
      <CardContent>
        <div className="grid gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-2">
          {rows.map((row) => (
            <div key={row.label} className="sm:odd:pr-2">
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">{row.label}</p>
              <p className={cn("mt-1 whitespace-pre-wrap font-semibold text-slate-900", row.mono ? "font-mono text-xs" : "text-sm")}>
                {row.value}
              </p>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  )
}

export function FilePreviewCard({ file }: { file: CertificateDetail["file"] }) {
  const fileUrl = file?.url
    ? file.url.startsWith("http")
      ? file.url
      : `${process.env.NEXT_PUBLIC_API_BASE_URL?.replace(/\/$/, "") ?? "http://localhost:4000"}${file.url}`
    : ""

  return (
    <Card className="border-slate-200 bg-white shadow-sm">
      <CardHeader className="space-y-1.5">
        <CardTitle className="text-base text-slate-900">Uploaded file</CardTitle>
        <CardDescription className="text-xs text-slate-500">Source certificate used for OCR and auditing.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {!file ? (
          <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
            <div className="flex items-start gap-2">
              <AlertTriangle size={18} className="mt-0.5 text-amber-700" />
              <div>
                <p className="font-semibold">No source file</p>
                <p className="mt-1 text-xs text-amber-900/80">Upload a certificate file to enable OCR and verification.</p>
              </div>
            </div>
          </div>
        ) : (
          <div className="grid gap-3 lg:grid-cols-[1fr_320px]">
            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-slate-50">
              <div className="flex h-56 items-center justify-center p-2 text-center">
                {fileUrl && file.kind === "image" ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={fileUrl} alt={file.filename} className="max-h-full max-w-full rounded-xl object-contain" />
                ) : fileUrl && file.kind === "pdf" ? (
                  <iframe src={fileUrl} title={file.filename} className="h-full w-full rounded-xl bg-white" />
                ) : (
                  <div className="max-w-xs">
                    <div className="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-white text-slate-700">
                      <FileText size={20} />
                    </div>
                    <p className="mt-3 text-sm font-semibold text-slate-900">File preview unavailable</p>
                    <p className="mt-1 text-xs text-slate-500">
                      Stored file URL is missing.
                    </p>
                  </div>
                )}
              </div>
            </div>

            <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4">
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">File metadata</p>
              <div className="space-y-1">
                <p className="truncate text-sm font-semibold text-slate-900">{file.filename}</p>
                <p className="text-xs text-slate-500">
                  {file.fileType} • {formatBytes(file.sizeBytes)}
                </p>
                <p className="text-xs text-slate-500">Uploaded at: {file.uploadedAt}</p>
                <p className="text-xs text-slate-500">Uploaded by: {file.uploadedBy}</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="outline"
                  className="h-10 rounded-xl border-slate-200 text-slate-700 hover:bg-slate-50"
                  onClick={() => fileUrl && window.open(fileUrl, "_blank", "noopener,noreferrer")}
                >
                  View File
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  className="h-10 rounded-xl border-slate-200 text-slate-700 hover:bg-slate-50"
                  onClick={() => fileUrl && window.open(fileUrl, "_blank", "noopener,noreferrer")}
                >
                  Download
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  className="h-10 rounded-xl border-slate-200 text-slate-700 hover:bg-slate-50"
                  onClick={() => window.location.assign(`/dashboard/certificates/${file.filename}?replace=1`)}
                >
                  Replace File
                </Button>
              </div>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  )
}

export function OCRSummaryCard({
  ocr,
}: {
  ocr: CertificateDetail["ocr"]
}) {
  const tone = ocr.status === "FAILED" ? "danger" : ocr.status === "REVIEWED" ? "success" : "warning"
  return (
    <Card className="border-slate-200 bg-white shadow-sm">
      <CardHeader className="space-y-1.5">
        <div className="flex items-start justify-between gap-2">
          <div>
            <CardTitle className="text-base text-slate-900">OCR review summary</CardTitle>
            <CardDescription className="text-xs text-slate-500">High-level OCR stats and review status.</CardDescription>
          </div>
          <Badge tone={tone} className="rounded-lg">
            {ocr.status.replaceAll("_", " ")}
          </Badge>
        </div>
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        <div className="grid gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-2">
          <Row label="OCR confidence" value={`${Math.round(ocr.confidence * 100)}%`} />
          <Row label="Extracted fields" value={`${ocr.extractedFieldCount}`} />
          <Row label="Reviewed by" value={ocr.reviewedBy || "—"} />
          <Row label="Reviewed at" value={ocr.reviewedAt || "—"} mono />
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2">
          {ocr.hasLowConfidenceWarning ? (
            <Badge tone="warning" className="rounded-lg bg-amber-100 text-amber-800">
              Low confidence warning
            </Badge>
          ) : (
            <Badge tone="success" className="rounded-lg bg-emerald-50 text-emerald-700">
              No warnings
            </Badge>
          )}
        </div>
      </CardContent>
    </Card>
  )
}

function Row({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="flex items-start justify-between gap-3">
      <span className="text-xs text-slate-500">{label}</span>
      <span className={cn("text-xs font-semibold text-slate-800", mono ? "font-mono" : null)}>{value}</span>
    </div>
  )
}

export function CanonicalDataCard({ canonical, onCopy }: { canonical: string; onCopy: () => void }) {
  return (
    <Card className="border-slate-200 bg-white shadow-sm">
      <CardHeader className="space-y-1.5">
        <div className="flex items-start justify-between gap-2">
          <div>
            <CardTitle className="text-base text-slate-900">Canonical data</CardTitle>
            <CardDescription className="text-xs text-slate-500">
              Normalized certificate data before hashing.
            </CardDescription>
          </div>
          <Button
            type="button"
            variant="outline"
            className="h-9 rounded-xl border-slate-200 text-slate-700 hover:bg-slate-50"
            onClick={onCopy}
          >
            <Copy size={14} className="mr-2" />
            Copy
          </Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-2">
        <div className="max-h-40 overflow-auto rounded-2xl border border-slate-200 bg-[#0B1F4A] p-3">
          <p className="break-words font-mono text-xs leading-5 text-white/90">{canonical}</p>
        </div>
        <p className="text-xs text-slate-500">
          This string is used to generate the final hash fingerprint written to blockchain.
        </p>
      </CardContent>
    </Card>
  )
}

export function BlockchainInfoCard({
  detail,
  onCopyHash,
  onCopySig,
}: {
  detail: CertificateDetail
  onCopyHash: () => void
  onCopySig: () => void
}) {
  const verified = detail.status === "ISSUED" && detail.blockchain.txStatus === "CONFIRMED"
  const explorerUrl = solanaExplorerTxUrl(detail.blockchain.txSignature, detail.blockchain.network)
  const txTone: "neutral" | "warning" | "success" | "danger" =
    detail.blockchain.txStatus === "CONFIRMED"
      ? "success"
      : detail.blockchain.txStatus === "PENDING"
        ? "warning"
        : detail.blockchain.txStatus === "FAILED"
          ? "danger"
          : "neutral"

  return (
    <Card className="border-slate-200 bg-white shadow-sm">
      <CardHeader className="space-y-1.5">
        <CardTitle className="text-base text-slate-900">Hash & blockchain</CardTitle>
        <CardDescription className="text-xs text-slate-500">On-chain fingerprint and transaction details.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        <div className="space-y-2 rounded-2xl border border-slate-200 bg-slate-50 p-4">
          <div className="flex items-start justify-between gap-3">
            <span className="text-xs text-slate-500">SHA-256</span>
            <button
              type="button"
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#123B84] hover:text-[#0F2D65]"
              onClick={onCopyHash}
            >
              <Copy size={14} />
              Copy
            </button>
          </div>
          <p className="break-all font-mono text-xs text-slate-800">{detail.sha256Hash}</p>
        </div>

        <div className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4">
          <Row label="Network" value={detail.blockchain.network} />
          <Row label="Issuer wallet" value={detail.blockchain.issuerWallet} mono />
          <div className="flex items-start justify-between gap-3">
            <span className="text-xs text-slate-500">Tx status</span>
            <Badge tone={txTone} className="rounded-lg">
              {detail.blockchain.txStatus.replaceAll("_", " ")}
            </Badge>
          </div>
          <div className="flex items-start justify-between gap-3">
            <span className="text-xs text-slate-500">Tx signature</span>
            <button
              type="button"
              className={cn(
                "inline-flex items-center gap-1 text-xs font-semibold",
                detail.blockchain.txSignature ? "text-[#123B84] hover:text-[#0F2D65]" : "text-slate-400"
              )}
              onClick={onCopySig}
              disabled={!detail.blockchain.txSignature}
            >
              <Copy size={14} />
              Copy
            </button>
          </div>
          <p className={cn("break-all font-mono text-xs", detail.blockchain.txSignature ? "text-slate-800" : "text-slate-400")}>
            {detail.blockchain.txSignature || "—"}
          </p>
          <Row label="Block time" value={detail.blockchain.blockTime || "—"} mono />
        </div>

        {explorerUrl ? (
          <Button
            type="button"
            variant="outline"
            className="h-10 rounded-xl border-slate-200 text-slate-700 hover:bg-slate-50"
            onClick={() => window.open(explorerUrl, "_blank", "noopener,noreferrer")}
          >
            <ExternalLink size={16} className="mr-2" />
            View Explorer
          </Button>
        ) : null}

        {verified ? (
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-3">
            <div className="flex items-start gap-2">
              <CheckCircle2 size={18} className="mt-0.5 text-emerald-700" />
              <div>
                <p className="font-semibold text-emerald-900">Verified on-chain</p>
                <p className="mt-1 text-xs text-emerald-900/80">
                  The public page can verify against the confirmed transaction record.
                </p>
              </div>
            </div>
          </div>
        ) : (
          <div className="rounded-2xl border border-slate-200 bg-white p-3 text-xs text-slate-600">
            No blockchain issuance record yet.
          </div>
        )}
      </CardContent>
    </Card>
  )
}

export function ActivityTimelineCard({
  items,
}: {
  items: CertificateDetail["timeline"]
}) {
  return (
    <Card className="border-slate-200 bg-white shadow-sm">
      <CardHeader className="space-y-1.5">
        <CardTitle className="text-base text-slate-900">Activity timeline</CardTitle>
        <CardDescription className="text-xs text-slate-500">Key events for audit and traceability.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="space-y-3">
          {items.map((item, idx) => (
            <div key={`${item.title}-${idx}`} className="flex items-start gap-3">
              <div className="mt-0.5 flex flex-col items-center">
                <span className="inline-flex h-8 w-8 items-center justify-center rounded-2xl bg-slate-100 text-slate-700">
                  <CheckCircle2 size={16} />
                </span>
                {idx < items.length - 1 ? <span className="mt-2 h-8 w-px bg-slate-200" /> : null}
              </div>
              <div className="flex-1 rounded-2xl border border-slate-200 bg-white px-3 py-2">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <p className="text-sm font-semibold text-slate-900">{item.title}</p>
                  <p className="font-mono text-xs text-slate-500">{item.time}</p>
                </div>
                <p className="mt-1 text-xs text-slate-600">Actor: {item.actor}</p>
                {item.note ? <p className="mt-1 text-xs text-slate-500">{item.note}</p> : null}
              </div>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  )
}

export function StatusBanner({
  tone,
  message,
}: {
  tone: "warning" | "danger"
  message: string
}) {
  const className =
    tone === "warning" ? "border-amber-200 bg-amber-50 text-amber-900" : "border-red-200 bg-red-50 text-red-900"
  return (
    <div className={cn("rounded-2xl border px-4 py-3 text-sm shadow-sm", className)}>
      <div className="flex items-start gap-2">
        <AlertTriangle size={18} className={cn("mt-0.5", tone === "warning" ? "text-amber-700" : "text-red-700")} />
        <p className="font-semibold">{message}</p>
      </div>
    </div>
  )
}

export function MetadataSideCard({
  metadata,
}: {
  metadata: CertificateDetail["metadata"]
}) {
  return (
    <Card className="border-slate-200 bg-white shadow-sm">
      <CardHeader className="space-y-1.5">
        <CardTitle className="text-base text-slate-900">Metadata</CardTitle>
        <CardDescription className="text-xs text-slate-500">Additional details for auditing.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        <div className="grid gap-2 rounded-2xl border border-slate-200 bg-slate-50 p-4">
          <Row label="Created by" value={metadata.createdBy} />
          <Row label="Created at" value={metadata.createdAt} mono />
          <Row label="Last updated" value={metadata.lastUpdated} mono />
          <Row label="Approved by" value={metadata.approvedBy || "—"} />
          <Row label="Approved at" value={metadata.approvedAt || "—"} mono />
          <Row label="Revoked by" value={metadata.revokedBy || "—"} />
          <Row label="Revoked at" value={metadata.revokedAt || "—"} mono />
        </div>

        {metadata.rejectionReason ? (
          <div className="rounded-2xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
            <p className="font-semibold">Rejection reason</p>
            <p className="mt-1">{metadata.rejectionReason}</p>
          </div>
        ) : null}
        {metadata.revocationReason ? (
          <div className="rounded-2xl border border-red-200 bg-red-50 p-3 text-xs text-red-900">
            <p className="font-semibold">Revocation reason</p>
            <p className="mt-1">{metadata.revocationReason}</p>
          </div>
        ) : null}
      </CardContent>
    </Card>
  )
}

export function LoadingSkeleton() {
  return (
    <div className="space-y-4">
      <div className="h-24 animate-pulse rounded-2xl border border-slate-200 bg-white" />
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="space-y-4">
          {Array.from({ length: 5 }).map((_, idx) => (
            <div key={idx} className="h-56 animate-pulse rounded-2xl border border-slate-200 bg-white" />
          ))}
        </div>
        <div className="space-y-4">
          {Array.from({ length: 3 }).map((_, idx) => (
            <div key={idx} className="h-56 animate-pulse rounded-2xl border border-slate-200 bg-white" />
          ))}
        </div>
      </div>
    </div>
  )
}
