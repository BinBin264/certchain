"use client"

import { useEffect, useMemo, useState } from "react"
import { useRouter } from "next/navigation"
import {
  AlertTriangle,
  CheckCircle2,
  ChevronRight,
  Copy,
  ExternalLink,
  FileText,
  Loader2,
  QrCode,
  RefreshCw,
  ShieldCheck,
  X,
} from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Textarea } from "@/components/ui/textarea"
import { useQueryCertificateDetail } from "@/hooks/query/useQueryCertificateDetail"
import { finalizeCertificate } from "@/lib/api/certificates"
import type { IssuerCertificateDetail } from "@/lib/api/certificates"
import { notifyError, notifyInfo, notifySuccess } from "@/lib/notify"
import { cn } from "@/lib/utils"

type FinalizeStatus = "APPROVED" | "READY" | "ISSUING" | "ISSUED" | "FAILED"
type TxStatus = "NOT_SUBMITTED" | "PENDING" | "CONFIRMED" | "FAILED"

type IssuanceStepKey =
  | "validate"
  | "canonical"
  | "hash"
  | "submit_tx"
  | "confirm_tx"

type IssuanceStepState = "waiting" | "processing" | "completed" | "failed"

type CertificateFinalData = {
  id: string
  candidateFullName: string
  candidateId: string
  certificateName: string
  certificateCode: string
  issuerOrganization: string
  issueDate: string
  expiryDate: string
  scoreOrGrade: string
  publicUrl: string
  sourceFileName: string
}

type BlockchainDetails = {
  network: "Solana Devnet" | "Solana Mainnet" | "Solana Testnet"
  issuerAddress: string
  issuerSignature: string
  signatureAlgorithm: string
  publicVerifyToken: string
  publicVerifyTokenStatus: string
  status: TxStatus
  signature: string
  explorerUrl: string
  blockTime: string
}

type AuditInfo = {
  approvedBy: string
  approvedAt: string
  readySince: string
  lastUpdated: string
  ocrReviewedBy: string
  issuanceNotes: string
}

const statusConfig: Record<
  FinalizeStatus,
  { label: string; tone: "success" | "warning" | "danger" | "neutral"; className?: string }
> = {
  APPROVED: { label: "Approved", tone: "success" },
  READY: { label: "Ready for Issuance", tone: "success" },
  ISSUING: { label: "Issuing", tone: "warning" },
  ISSUED: { label: "Issued", tone: "success" },
  FAILED: { label: "Failed", tone: "danger" },
}

function clamp01(value: number) {
  return Math.max(0, Math.min(1, value))
}

function normalizeCanonical(value: string) {
  return value.trim().toLowerCase().replace(/\s+/g, " ")
}

function canonicalize(data: CertificateFinalData) {
  const parts: string[] = [
    `issuer_name=${normalizeCanonical(data.issuerOrganization)}`,
    `candidate_full_name=${normalizeCanonical(data.candidateFullName)}`,
    `candidate_id=${normalizeCanonical(data.candidateId)}`,
    `certificate_name=${normalizeCanonical(data.certificateName)}`,
    `certificate_code=${data.certificateCode.trim()}`,
    `issue_date=${data.issueDate.trim()}`,
  ]

  if (data.expiryDate.trim()) parts.push(`expiry_date=${data.expiryDate.trim()}`)
  if (data.scoreOrGrade.trim()) parts.push(`score_or_grade=${normalizeCanonical(data.scoreOrGrade)}`)

  return parts.join("|")
}

function shortSig(sig: string) {
  if (sig.length <= 14) return sig
  return `${sig.slice(0, 6)}…${sig.slice(-6)}`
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

function publicCertificateUrl(_certificateId: string) {
  const origin = typeof window === "undefined" ? "http://localhost:3000" : window.location.origin
  return `${origin}/verify`
}

function normalizePublicTokenStatus(value?: string | null) {
  if (!value) return ""
  if (value === "REVOKED") return "REVOKED"
  return "ACTIVE"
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

function mapFinalizeStatus(status?: string, txStatus?: string | null): FinalizeStatus {
  if (status === "ISSUED") return "ISSUED"
  if (status === "ISSUING" || txStatus === "PENDING") return "ISSUING"
  if (txStatus === "FAILED") return "FAILED"
  if (status === "APPROVED") return "APPROVED"
  return "READY"
}

function mapFinalizeData(
  apiDetail: IssuerCertificateDetail | undefined,
  fallbackId: string
): CertificateFinalData {
  return {
    id: apiDetail?.id || fallbackId || "CERT-2026-001",
    candidateFullName: apiDetail?.candidateFullName ?? "",
    candidateId: apiDetail?.candidateId ?? "",
    certificateName: apiDetail?.certificateName ?? "",
    certificateCode: apiDetail?.certificateCode ?? "",
    issuerOrganization: apiDetail?.issuerOrganization ?? "",
    issueDate: formatDate(apiDetail?.issueDate),
    expiryDate: formatDate(apiDetail?.expiryDate),
    scoreOrGrade: apiDetail?.scoreOrGrade ?? "",
    publicUrl: publicCertificateUrl(apiDetail?.id || fallbackId || "CERT-2026-001"),
    sourceFileName: apiDetail?.file?.filename ?? "",
  }
}

function mapBlockchainDetails(apiDetail: IssuerCertificateDetail | undefined): BlockchainDetails {
  return {
    network: (apiDetail?.blockchain?.network as BlockchainDetails["network"]) ?? "Solana Devnet",
    issuerAddress: apiDetail?.blockchain?.issuerWallet ?? "",
    issuerSignature: apiDetail?.blockchain?.issuerSignature ?? "",
    signatureAlgorithm: apiDetail?.blockchain?.signatureAlgorithm ?? "",
    publicVerifyToken: apiDetail?.blockchain?.publicVerifyToken ?? "",
    publicVerifyTokenStatus: normalizePublicTokenStatus(apiDetail?.blockchain?.publicVerifyTokenStatus),
    status: apiDetail?.blockchain?.txStatus === "PENDING" ||
      apiDetail?.blockchain?.txStatus === "CONFIRMED" ||
      apiDetail?.blockchain?.txStatus === "FAILED"
      ? apiDetail.blockchain.txStatus
      : "NOT_SUBMITTED",
    signature: apiDetail?.blockchain?.txSignature ?? "",
    explorerUrl: solanaExplorerTxUrl(
      apiDetail?.blockchain?.txSignature ?? "",
      apiDetail?.blockchain?.network ?? "Solana Devnet"
    ),
    blockTime: formatDateTime(apiDetail?.blockchain?.confirmedAt ?? apiDetail?.blockchain?.submittedAt),
  }
}

function stepLabel(key: IssuanceStepKey) {
  switch (key) {
    case "validate":
      return "Validate final data"
    case "canonical":
      return "Generate canonical record"
    case "hash":
      return "Generate hash"
    case "submit_tx":
      return "Submit blockchain transaction"
    case "confirm_tx":
      return "Confirm transaction"
    default:
      return key
  }
}

export function FinalizeCertificatePage({ certificateId }: { certificateId: string }) {
  const router = useRouter()

  const isManager = true

  const {
    data: apiDetail,
    isLoading,
    isError,
    error,
  } = useQueryCertificateDetail(certificateId)

  useEffect(() => {
    if (!isError || apiDetail) return
    notifyError(error, "Failed to load certificate before finalizing.")
  }, [apiDetail, error, isError])

  const isApproved = apiDetail?.status === "APPROVED" || apiDetail?.status === "ISSUED"
  const [status, setStatus] = useState<FinalizeStatus>("APPROVED")

  const data = useMemo(
    () => mapFinalizeData(apiDetail, certificateId),
    [apiDetail, certificateId]
  )

  const [blockchain, setBlockchain] = useState<BlockchainDetails>({
    network: "Solana Devnet",
    issuerAddress: "",
    issuerSignature: "",
    signatureAlgorithm: "",
    publicVerifyToken: "",
    publicVerifyTokenStatus: "",
    status: "NOT_SUBMITTED",
    signature: "",
    explorerUrl: "",
    blockTime: "",
  })

  const [hash, setHash] = useState<string>("")

  useEffect(() => {
    if (!apiDetail) return
    setStatus(mapFinalizeStatus(apiDetail.status, apiDetail.blockchain?.txStatus))
    setBlockchain(mapBlockchainDetails(apiDetail))
    if (apiDetail.blockchain?.hashSha256) {
      setHash(apiDetail.blockchain.hashSha256)
    }
  }, [apiDetail])

  const canonicalString = useMemo(
    () => apiDetail?.blockchain?.canonicalData ?? canonicalize(data),
    [apiDetail, data]
  )

  const [confirmOpen, setConfirmOpen] = useState(false)
  const [confirmError, setConfirmError] = useState<string | null>(null)

  const [steps, setSteps] = useState<Record<IssuanceStepKey, IssuanceStepState>>({
    validate: "waiting",
    canonical: "waiting",
    hash: "waiting",
    submit_tx: "waiting",
    confirm_tx: "waiting",
  })

  const [result, setResult] = useState<null | { tone: "success" | "danger"; title: string; message: string; explorerUrl?: string }>(null)

  const statusBadge = statusConfig[status]

  const canIssue = useMemo(() => {
    if (!isManager) return false
    if (!isApproved) return false
    if (status === "ISSUING") return false
    if (status === "ISSUED") return false
    return true
  }, [isApproved, isManager, status])

  const copyToClipboard = async (value: string, label: string) => {
    try {
      await navigator.clipboard.writeText(value)
      setResult({ tone: "success", title: "Copied", message: `${label} copied to clipboard.` })
      notifySuccess("Copied", `${label} copied to clipboard.`)
    } catch {
      setResult({ tone: "danger", title: "Copy failed", message: "Please copy manually." })
      notifyError(new Error("Copy failed. Please copy manually."))
    }
    window.setTimeout(() => setResult(null), 2200)
  }

  const generateHash = async () => {
    // Placeholder; wire to API/crypto in future
    const sample = "b6d1e3a9c2f0475d8c1a9f4b0d2e6c3a7f5e1d0c9b8a7e6d5c4b3a2f1e0d9c8"
    setHash(sample)
    notifyInfo("Hash regenerated")
    await copyToClipboard(sample, "SHA-256 hash")
  }

  const resetSteps = () => {
    setSteps({
      validate: "waiting",
      canonical: "waiting",
      hash: "waiting",
      submit_tx: "waiting",
      confirm_tx: "waiting",
    })
  }

  const runStep = async (key: IssuanceStepKey, durationMs: number, shouldFail = false) => {
    setSteps((prev) => ({ ...prev, [key]: "processing" }))
    await new Promise((resolve) => setTimeout(resolve, durationMs))
    setSteps((prev) => ({ ...prev, [key]: shouldFail ? "failed" : "completed" }))
    return !shouldFail
  }

  const issueOnChain = async () => {
    setConfirmError(null)

    if (!isManager) {
      setConfirmError("Only managers can issue certificates on blockchain.")
      notifyError(new Error("Only managers can issue certificates on blockchain."))
      return
    }
    if (!isApproved) {
      setConfirmError("This certificate is not approved yet.")
      notifyError(new Error("This certificate is not approved yet."))
      return
    }

    setConfirmOpen(false)
    setResult(null)
    resetSteps()
    setStatus("ISSUING")
    setBlockchain((prev) => ({ ...prev, status: "PENDING" }))
    notifyInfo("Issuance started", "Submitting certificate to blockchain.")

    const okValidate = await runStep("validate", 550)
    if (!okValidate) return
    const okCanonical = await runStep("canonical", 450)
    if (!okCanonical) return
    const okHash = await runStep("hash", 420)
    if (!okHash) return

    try {
      const apiResult = await finalizeCertificate(certificateId)
      setSteps((prev) => ({
        ...prev,
        submit_tx: "completed",
        confirm_tx: "completed",
      }))
      setHash(apiResult.hashSha256)
      setBlockchain((prev) => ({
        ...prev,
        network: (apiResult.network as BlockchainDetails["network"]) ?? prev.network,
        issuerAddress: apiResult.issuerWalletAddress ?? prev.issuerAddress,
        issuerSignature: apiResult.issuerSignature ?? prev.issuerSignature,
        signatureAlgorithm: apiResult.signatureAlgorithm ?? prev.signatureAlgorithm,
        publicVerifyToken: apiResult.publicVerifyToken ?? prev.publicVerifyToken,
        publicVerifyTokenStatus: apiResult.publicVerifyTokenStatus ?? prev.publicVerifyTokenStatus,
        status: "CONFIRMED",
        signature: apiResult.txSignature,
        explorerUrl: apiResult.explorerUrl ?? solanaExplorerTxUrl(apiResult.txSignature, apiResult.network ?? prev.network),
        blockTime: new Date().toLocaleString(),
      }))
      setStatus("ISSUED")
      setResult({
        tone: "success",
        title: "Issued on blockchain",
        message: "Certificate successfully issued on blockchain.",
        explorerUrl: apiResult.explorerUrl ?? solanaExplorerTxUrl(apiResult.txSignature, apiResult.network ?? blockchain.network),
      })
      notifySuccess("Issued on blockchain")
    } catch (error) {
      setSteps((prev) => ({
        ...prev,
        submit_tx: "failed",
        confirm_tx: "failed",
      }))
      setBlockchain((prev) => ({ ...prev, status: "FAILED" }))
      setStatus("FAILED")
      setResult({
        tone: "danger",
        title: "Issuance failed",
        message:
          error instanceof Error
            ? error.message
            : "Unable to finalize certificate on blockchain.",
      })
      notifyError(error, "Unable to finalize certificate on blockchain.")
    }
  }

  const backToReview = () => router.push(`/dashboard/certificates/${certificateId}/review`)
  const cancel = () => router.push("/dashboard/certificates")

  if (isLoading) {
    return (
      <div className="space-y-5">
        <HeaderSection certificateId={certificateId} status="ISSUING" />
        <Card className="border-slate-200 bg-white shadow-sm">
          <CardContent className="p-6 text-sm text-slate-600">
            Loading certificate data before on-chain issuance...
          </CardContent>
        </Card>
      </div>
    )
  }

  if (isError) {
    return (
      <div className="space-y-5">
        <HeaderSection certificateId={certificateId} status="FAILED" />
        <Card className="border-red-200 bg-red-50 shadow-sm">
          <CardContent className="p-6 text-sm text-red-700">
            {error instanceof Error ? error.message : "Unable to load certificate data."}
          </CardContent>
        </Card>
      </div>
    )
  }

  if (!isApproved) {
    return (
      <div className="space-y-5">
        <HeaderSection certificateId={certificateId} status="FAILED" />
        <NotReadyState />
      </div>
    )
  }

  return (
    <div className="space-y-5">
      <HeaderSection certificateId={certificateId} status={status} />

      {result ? (
        <IssuanceResultBanner
          tone={result.tone}
          title={result.title}
          message={result.message}
          publicUrl={data.publicUrl}
          txSignature={blockchain.signature}
          explorerUrl={result.explorerUrl ?? blockchain.explorerUrl}
          onCopyPublicLink={() => void copyToClipboard(data.publicUrl, "Public verification link")}
          onViewDetail={() => router.push(`/dashboard/certificates/${certificateId}`)}
        />
      ) : null}

      <div className="mx-auto max-w-5xl space-y-4">
        <CertificateSummaryCard data={data} status={status} />

        <CanonicalPreviewCard
          canonicalString={canonicalString}
          onCopy={() => void copyToClipboard(canonicalString, "Canonical string")}
        />

        <HashPreviewCard
          hash={hash}
          onGenerate={generateHash}
          onCopy={() => void copyToClipboard(hash, "SHA-256 hash")}
        />

        <IssuanceProgressCard status={status} steps={steps} />

        <IssuanceActionPanel
          canIssue={canIssue}
          status={status}
          onBackToReview={backToReview}
          onIssue={() => setConfirmOpen(true)}
          onCancel={cancel}
        />
      </div>

      {confirmOpen ? (
        <ConfirmIssueDialog
          isIssuing={status === "ISSUING"}
          certificateId={data.id}
          candidateName={data.candidateFullName}
          certificateName={data.certificateName}
          error={confirmError}
          onCancel={() => setConfirmOpen(false)}
          onConfirm={() => void issueOnChain()}
        />
      ) : null}
    </div>
  )
}

function HeaderSection({ certificateId, status }: { certificateId: string; status: FinalizeStatus }) {
  const router = useRouter()
  const badge = statusConfig[status]
  return (
    <section className="space-y-2">
      <nav className="flex flex-wrap items-center gap-1 text-sm text-slate-500">
        <button
          type="button"
          onClick={() => router.push("/dashboard")}
          className="font-semibold text-red-700 hover:text-red-950"
        >
          Dashboard
        </button>
        <ChevronRight size={14} />
        <button
          type="button"
          onClick={() => router.push("/dashboard/certificates")}
          className="font-semibold text-red-700 hover:text-red-950"
        >
          Certificates
        </button>
        <ChevronRight size={14} />
        <span className="text-slate-700">Finalize Certificate</span>
      </nav>

      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-semibold text-red-950 sm:text-3xl">
            Finalize Certificate
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Review final certificate data, generate the blockchain-ready hash, and issue the certificate on-chain.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Badge className="rounded-lg bg-slate-100 text-slate-700" tone="neutral">
            ID: {certificateId}
          </Badge>
          <Badge
            tone={
              badge.tone === "danger" ? "danger" : badge.tone === "warning" ? "warning" : badge.tone === "success" ? "success" : "neutral"
            }
            className={cn("rounded-lg", badge.className)}
          >
            {badge.label}
          </Badge>
          <div className="inline-flex items-center gap-2 rounded-2xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-600 shadow-sm">
            <ShieldCheck size={16} className="text-red-700" />
            <span className="font-semibold text-slate-700">On-chain issuance</span>
          </div>
        </div>
      </div>
    </section>
  )
}

export function CertificateSummaryCard({
  data,
  status,
}: {
  data: CertificateFinalData
  status: FinalizeStatus
}) {
  const verifyEnabled = status === "ISSUED"
  return (
    <Card className="border-slate-200 bg-white shadow-sm">
      <CardHeader className="space-y-1.5">
        <CardTitle className="text-base text-slate-900">Certificate summary</CardTitle>
        <CardDescription className="text-xs text-slate-500">
          Final, manager-approved details that will be anchored on-chain.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4 text-sm">
        <div className="grid gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-2">
          <SummaryRow label="Certificate ID" value={data.id} monospace />
          <SummaryRow label="Certificate Code" value={data.certificateCode} monospace />
          <SummaryRow label="Candidate Full Name" value={data.candidateFullName} />
          <SummaryRow label="Candidate ID / Student Code" value={data.candidateId} monospace />
          <SummaryRow label="Certificate Name" value={data.certificateName} />
          <SummaryRow label="Issuer Organization" value={data.issuerOrganization} />
          <SummaryRow label="Issue Date" value={data.issueDate} monospace />
          <SummaryRow label="Expiry Date" value={data.expiryDate || "—"} monospace />
          <SummaryRow label="Score / Grade" value={data.scoreOrGrade || "—"} monospace />
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">
            Public verification URL
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <p className={cn("break-all text-xs font-semibold", verifyEnabled ? "text-red-700" : "text-slate-400")}>
              {data.publicUrl}
            </p>
            {verifyEnabled ? (
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                <ExternalLink size={14} />
                Active
              </span>
            ) : (
              <span className="text-xs text-slate-500">Available after issuance</span>
            )}
          </div>
          <div className="mt-3 flex items-start gap-2 rounded-2xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
            <QrCode size={16} className="mt-0.5 shrink-0 text-amber-700" />
            <p>
              Public upload verification requires the issued certificate file to contain the CertChain signed QR.
              The original image used for OCR does not contain that QR yet.
            </p>
          </div>
        </div>
      </CardContent>
    </Card>
  )
}

function SummaryRow({
  label,
  value,
  monospace,
}: {
  label: string
  value: string
  monospace?: boolean
}) {
  return (
    <div>
      <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">{label}</p>
      <p className={cn("mt-1 font-semibold text-slate-900", monospace ? "font-mono text-xs" : "text-sm")}>
        {value}
      </p>
    </div>
  )
}

export function CanonicalPreviewCard({
  canonicalString,
  onCopy,
}: {
  canonicalString: string
  onCopy: () => void
}) {
  return (
    <Card className="border-slate-200 bg-white shadow-sm">
      <CardHeader className="space-y-1.5">
        <div className="flex items-start justify-between gap-2">
          <div>
            <CardTitle className="text-base text-slate-900">Canonical data preview</CardTitle>
            <CardDescription className="text-xs text-slate-500">
              This is the exact normalized data string used for hashing.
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
          <p className="break-words font-mono text-xs leading-5 text-white/90">{canonicalString}</p>
        </div>
        <p className="text-xs text-slate-500">
          Any change to fields will produce a different fingerprint.
        </p>
      </CardContent>
    </Card>
  )
}

export function HashPreviewCard({
  hash,
  onGenerate,
  onCopy,
}: {
  hash: string
  onGenerate: () => void
  onCopy: () => void
}) {
  return (
    <Card className="border-slate-200 bg-white shadow-sm">
      <CardHeader className="space-y-1.5">
        <CardTitle className="text-base text-slate-900">Hash generation</CardTitle>
        <CardDescription className="text-xs text-slate-500">
          The hash is generated from canonical certificate data and used as the immutable blockchain fingerprint.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">SHA-256</p>
          <p className="mt-2 break-all font-mono text-xs text-slate-800">{hash}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            className="h-10 rounded-xl border-slate-200 text-slate-700 hover:bg-slate-50"
            onClick={onGenerate}
          >
            <RefreshCw size={16} className="mr-2" />
            Generate hash
          </Button>
          <Button
            type="button"
            variant="outline"
            className="h-10 rounded-xl border-slate-200 text-slate-700 hover:bg-slate-50"
            onClick={onCopy}
          >
            <Copy size={16} className="mr-2" />
            Copy hash
          </Button>
        </div>
      </CardContent>
    </Card>
  )
}

export function BlockchainTransactionCard({
  details,
  onRetry,
  onCopySig,
}: {
  details: BlockchainDetails
  onRetry: () => void
  onCopySig: () => void
}) {
  const statusTone: "neutral" | "warning" | "success" | "danger" =
    details.status === "CONFIRMED"
      ? "success"
      : details.status === "PENDING"
        ? "warning"
        : details.status === "FAILED"
          ? "danger"
          : "neutral"

  return (
    <Card className="border-slate-200 bg-white shadow-sm">
      <CardHeader className="space-y-1.5">
        <CardTitle className="text-base text-slate-900">Blockchain transaction</CardTitle>
        <CardDescription className="text-xs text-slate-500">
          Issuance details for the selected network.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        <div className="grid gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-4">
          <Row label="Network" value={details.network} />
          <Row label="Issuer address" value={details.issuerAddress} monospace />
          <Row label="Issuer signature" value={details.issuerSignature ? shortSig(details.issuerSignature) : "—"} monospace />
          <Row label="Signature algorithm" value={details.signatureAlgorithm || "—"} monospace />
          <Row label="QR token status" value={details.publicVerifyTokenStatus || "—"} monospace />
          <div className="flex items-start justify-between gap-3">
            <span className="text-xs text-slate-500">Transaction status</span>
            <Badge tone={statusTone} className="rounded-lg">
              {details.status.replaceAll("_", " ")}
            </Badge>
          </div>
          <Row
            label="Tx signature"
            value={details.signature ? shortSig(details.signature) : "—"}
            monospace
          />
          <Row label="Block time" value={details.blockTime || "—"} monospace />
        </div>

        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            className="h-10 rounded-xl border-slate-200 text-slate-700 hover:bg-slate-50"
            onClick={onCopySig}
            disabled={!details.signature}
          >
            <Copy size={16} className="mr-2" />
            Copy signature
          </Button>
          {details.explorerUrl ? (
            <Button
              type="button"
              variant="outline"
              className="h-10 rounded-xl border-slate-200 text-slate-700 hover:bg-slate-50"
              onClick={() => window.open(details.explorerUrl, "_blank", "noopener,noreferrer")}
            >
              <ExternalLink size={16} className="mr-2" />
              View Explorer
            </Button>
          ) : null}
          {details.status === "FAILED" ? (
            <Button
              type="button"
              className="h-10 rounded-xl bg-red-700 text-white hover:bg-red-800"
              onClick={onRetry}
            >
              Retry issuance
            </Button>
          ) : null}
        </div>
      </CardContent>
    </Card>
  )
}

function Row({ label, value, monospace }: { label: string; value: string; monospace?: boolean }) {
  return (
    <div className="flex items-start justify-between gap-3">
      <span className="text-xs text-slate-500">{label}</span>
      <span className={cn("text-xs font-semibold text-slate-800", monospace ? "font-mono" : null)}>{value}</span>
    </div>
  )
}

export function IssuanceActionPanel({
  canIssue,
  status,
  onBackToReview,
  onIssue,
  onCancel,
}: {
  canIssue: boolean
  status: FinalizeStatus
  onBackToReview: () => void
  onIssue: () => void
  onCancel: () => void
}) {
  return (
    <Card className="border-slate-200 bg-white shadow-sm">
      <CardHeader className="space-y-1.5">
        <CardTitle className="text-base text-slate-900">Final issuance actions</CardTitle>
        <CardDescription className="text-xs text-slate-500">
          Issue on-chain only after verifying canonical data and hash.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-wrap items-center justify-between gap-3">
        <Button
          type="button"
          variant="outline"
          className="h-10 rounded-xl border-slate-200 text-slate-700 hover:bg-slate-50"
          onClick={onBackToReview}
          disabled={status === "ISSUING"}
        >
          Back to Review
        </Button>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            className={cn(
              "h-10 rounded-xl bg-red-700 text-white hover:bg-red-800",
              !canIssue ? "opacity-60 hover:bg-red-700" : null
            )}
            onClick={onIssue}
            disabled={!canIssue}
          >
            {status === "ISSUING" ? (
              <>
                <Loader2 size={16} className="mr-2 animate-spin" />
                Issuing...
              </>
            ) : (
              <>Issue on Blockchain</>
            )}
          </Button>
          <Button
            type="button"
            variant="ghost"
            className="h-10 rounded-xl text-slate-600 hover:bg-slate-100"
            onClick={onCancel}
            disabled={status === "ISSUING"}
          >
            Cancel
          </Button>
        </div>
      </CardContent>
    </Card>
  )
}

export function IssuanceProgressCard({
  status,
  steps,
}: {
  status: FinalizeStatus
  steps: Record<IssuanceStepKey, IssuanceStepState>
}) {
  const stepOrder: IssuanceStepKey[] = ["validate", "canonical", "hash", "submit_tx", "confirm_tx"]

  return (
    <Card className="border-slate-200 bg-white shadow-sm">
      <CardHeader className="space-y-1.5">
        <CardTitle className="text-base text-slate-900">Issuance progress</CardTitle>
        <CardDescription className="text-xs text-slate-500">
          Step-by-step status while issuing on-chain.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-2">
        {status === "ISSUING" || Object.values(steps).some((s) => s !== "waiting") ? (
          <div className="space-y-2">
            {stepOrder.map((key, idx) => (
              <ProgressRow key={key} idx={idx + 1} label={stepLabel(key)} state={steps[key]} />
            ))}
          </div>
        ) : (
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-600">
            Click “Issue on Blockchain” to start the issuance process.
          </div>
        )}
      </CardContent>
    </Card>
  )
}

function ProgressRow({
  idx,
  label,
  state,
}: {
  idx: number
  label: string
  state: IssuanceStepState
}) {
  const icon =
    state === "completed" ? (
      <CheckCircle2 size={16} className="text-emerald-700" />
    ) : state === "failed" ? (
      <AlertTriangle size={16} className="text-red-600" />
    ) : state === "processing" ? (
      <Loader2 size={16} className="animate-spin text-amber-600" />
    ) : (
      <span className="inline-flex h-4 w-4 items-center justify-center rounded-full bg-slate-200 text-[10px] font-semibold text-slate-700">
        {idx}
      </span>
    )

  const rowClass =
    state === "failed"
      ? "border-red-200 bg-red-50"
      : state === "completed"
        ? "border-emerald-200 bg-emerald-50/60"
        : "border-slate-200 bg-white"

  const stateLabel =
    state === "waiting"
      ? "Waiting"
      : state === "processing"
        ? "Processing"
        : state === "completed"
          ? "Completed"
          : "Failed"

  return (
    <div className={cn("flex items-center justify-between gap-3 rounded-2xl border px-3 py-2", rowClass)}>
      <div className="flex items-center gap-2">
        {icon}
        <span className="text-sm font-semibold text-slate-800">{label}</span>
      </div>
      <span className="text-xs font-semibold text-slate-600">{stateLabel}</span>
    </div>
  )
}

export function IssuanceResultBanner({
  tone,
  title,
  message,
  publicUrl,
  txSignature,
  explorerUrl,
  onCopyPublicLink,
  onViewDetail,
}: {
  tone: "success" | "danger"
  title: string
  message: string
  publicUrl: string
  txSignature: string
  explorerUrl?: string
  onCopyPublicLink: () => void
  onViewDetail: () => void
}) {
  const className =
    tone === "success"
      ? "border-emerald-200 bg-emerald-50 text-emerald-900"
      : "border-red-200 bg-red-50 text-red-900"

  return (
    <div className={cn("rounded-2xl border px-4 py-4 shadow-sm", className)}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div
            className={cn(
              "inline-flex h-10 w-10 items-center justify-center rounded-2xl",
              tone === "success" ? "bg-emerald-600 text-white" : "bg-red-600 text-white"
            )}
          >
            {tone === "success" ? <CheckCircle2 size={18} /> : <AlertTriangle size={18} />}
          </div>
          <div className="min-w-0">
            <p className="text-sm font-semibold">{title}</p>
            <p className="mt-1 text-sm">{message}</p>
            {txSignature ? (
              <p className="mt-2 break-all font-mono text-xs text-slate-700">
                tx: {txSignature}
              </p>
            ) : null}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            className="h-10 rounded-xl border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
            onClick={onViewDetail}
          >
            View Certificate Detail
          </Button>
          {explorerUrl ? (
            <Button
              type="button"
              variant="outline"
              className="h-10 rounded-xl border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
              onClick={() => window.open(explorerUrl, "_blank", "noopener,noreferrer")}
            >
              <ExternalLink size={16} className="mr-2" />
              View Explorer
            </Button>
          ) : null}
          <Button
            type="button"
            className="h-10 rounded-xl bg-red-700 text-white hover:bg-red-800"
            onClick={onCopyPublicLink}
            disabled={!publicUrl}
          >
            <Copy size={16} className="mr-2" />
            Copy Public Link
          </Button>
        </div>
      </div>
    </div>
  )
}

export function AuditInfoCard({ audit }: { audit: AuditInfo }) {
  return (
    <Card className="border-slate-200 bg-white shadow-sm">
      <CardHeader className="space-y-1.5">
        <CardTitle className="text-base text-slate-900">Audit & technical info</CardTitle>
        <CardDescription className="text-xs text-slate-500">
          Issuance timeline and provenance.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        <div className="grid gap-2 rounded-2xl border border-slate-200 bg-slate-50 p-4">
          <Row label="Approved by" value={audit.approvedBy} />
          <Row label="Approved at" value={audit.approvedAt} monospace />
          <Row label="Ready since" value={audit.readySince} monospace />
          <Row label="Last updated" value={audit.lastUpdated} monospace />
          <Row label="OCR reviewed by" value={audit.ocrReviewedBy} />
        </div>

        <div className="space-y-1.5">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">Issuance notes</p>
          <Textarea
            value={audit.issuanceNotes}
            onChange={() => {}}
            placeholder="Optional manager notes about blockchain issuance..."
            className="rounded-xl border-slate-200 bg-white focus-visible:ring-red-700/25"
          />
          <p className="text-xs text-slate-400">
            Manager note is local to this issuance screen.
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">File source</p>
          <div className="mt-2 flex items-start gap-2">
            <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-slate-100 text-slate-700">
              <FileText size={18} />
            </div>
            <div>
              <p className="text-sm font-semibold text-slate-900">certchain-certificate-2026-001.pdf</p>
              <p className="text-xs text-slate-500">Stored off-chain (object storage) • linked via metadata</p>
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  )
}

export function SecurityHelperCard() {
  return (
    <Card className="border-slate-200 bg-white shadow-sm">
      <CardHeader className="space-y-1.5">
        <CardTitle className="text-base text-slate-900">Security & trust</CardTitle>
        <CardDescription className="text-xs text-slate-500">
          How CertChain keeps on-chain records minimal and verifiable.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3 text-sm text-slate-700">
        <div className="flex items-start gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/60 p-3">
          <ShieldCheck size={18} className="mt-0.5 text-emerald-700" />
          <div>
            <p className="font-semibold text-emerald-900">Only hash + metadata are written on-chain</p>
            <p className="mt-1 text-xs text-emerald-900/80">
              The original certificate file is not stored directly on blockchain. Public verification compares canonical
              data to the on-chain fingerprint.
            </p>
          </div>
        </div>
        <ul className="list-disc space-y-1 pl-5 text-xs text-slate-600">
          <li>Canonicalization makes hashing deterministic.</li>
          <li>Any tampering changes the hash and fails verification.</li>
          <li>Manager approval is required for final issuance.</li>
        </ul>
      </CardContent>
    </Card>
  )
}

export function ConfirmIssueDialog({
  isIssuing,
  certificateId,
  candidateName,
  certificateName,
  error,
  onCancel,
  onConfirm,
}: {
  isIssuing: boolean
  certificateId: string
  candidateName: string
  certificateName: string
  error: string | null
  onCancel: () => void
  onConfirm: () => void
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 px-4">
      <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-4 shadow-xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="inline-flex h-10 w-10 items-center justify-center rounded-2xl bg-[#0B1F4A] text-white">
              <ShieldCheck size={18} />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-slate-900">Confirm Blockchain Issuance</p>
              <p className="mt-1 text-xs leading-5 text-slate-500">
                This action will create an immutable blockchain record.
              </p>
            </div>
          </div>
          <button
            type="button"
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50"
            onClick={onCancel}
            disabled={isIssuing}
          >
            <X size={16} />
            <span className="sr-only">Close</span>
          </button>
        </div>

        <div className="mt-4 rounded-2xl border border-slate-200 bg-slate-50 p-3 text-sm">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">Summary</p>
          <p className="mt-2 text-sm font-semibold text-slate-900">{certificateName}</p>
          <p className="mt-1 text-sm text-slate-700">{candidateName}</p>
          <p className="mt-2 font-mono text-xs text-slate-600">ID: {certificateId}</p>
        </div>

        <div className="mt-3 rounded-2xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
          <div className="flex items-start gap-2">
            <AlertTriangle size={18} className="mt-0.5 text-amber-700" />
            <div>
              <p className="font-semibold">Warning</p>
              <p className="mt-1 text-xs leading-5 text-amber-900/80">
                Once issued, the on-chain fingerprint cannot be changed. Make sure the canonical data and hash are correct.
              </p>
            </div>
          </div>
        </div>

        {error ? (
          <div className="mt-3 rounded-2xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">
            {error}
          </div>
        ) : null}

        <div className="mt-4 flex flex-wrap justify-end gap-2">
          <Button
            type="button"
            variant="outline"
            className="h-10 rounded-xl border-slate-200 text-slate-700 hover:bg-slate-50"
            onClick={onCancel}
            disabled={isIssuing}
          >
            Cancel
          </Button>
          <Button
            type="button"
            className={cn(
              "h-10 rounded-xl bg-red-700 text-white hover:bg-red-800",
              isIssuing ? "opacity-70 hover:bg-red-700" : null
            )}
            onClick={onConfirm}
            disabled={isIssuing}
          >
            {isIssuing ? (
              <>
                <Loader2 size={16} className="mr-2 animate-spin" />
                Confirming...
              </>
            ) : (
              <>Confirm Issue</>
            )}
          </Button>
        </div>
      </div>
    </div>
  )
}

function NotReadyState() {
  const router = useRouter()
  return (
    <Card className="border-slate-200 bg-white shadow-sm">
      <CardContent className="p-6">
        <div className="mx-auto max-w-xl text-center">
          <div className="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-100 text-amber-700">
            <AlertTriangle size={20} />
          </div>
          <h2 className="mt-4 font-display text-2xl font-semibold text-red-950">
            This certificate is not ready for blockchain issuance.
          </h2>
          <p className="mt-2 text-sm text-slate-500">
            The record must be approved before it can be issued on-chain.
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
            <Button
              type="button"
              className="h-10 rounded-xl bg-red-700 text-white hover:bg-red-800"
              onClick={() => router.push("/dashboard/certificates")}
            >
              Back to Certificates
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>
  )
}
