import { cn } from "@/lib/utils"
import type { BlockchainTxStatus, CertificateWorkflowStatus } from "@/types/dashboard"

const certificateStatusClasses: Record<CertificateWorkflowStatus, string> = {
  DRAFT: "bg-slate-100 text-slate-700 border-slate-200",
  PENDING_OCR: "bg-amber-50 text-amber-700 border-amber-200",
  PENDING_APPROVAL: "bg-orange-50 text-orange-700 border-orange-200",
  APPROVED: "bg-blue-50 text-blue-700 border-blue-200",
  ISSUING: "bg-indigo-50 text-indigo-700 border-indigo-200",
  ISSUED: "bg-emerald-50 text-emerald-700 border-emerald-200",
  REVOKED: "bg-rose-50 text-rose-700 border-rose-200",
  REJECTED: "bg-rose-50 text-rose-700 border-rose-200",
}

const blockchainStatusClasses: Record<BlockchainTxStatus, string> = {
  NOT_SUBMITTED: "bg-slate-100 text-slate-700 border-slate-200",
  CONFIRMED: "bg-emerald-50 text-emerald-700 border-emerald-200",
  PENDING: "bg-amber-50 text-amber-700 border-amber-200",
  FAILED: "bg-rose-50 text-rose-700 border-rose-200",
}

function normalizeStatusLabel(input: string) {
  return input
    .toLowerCase()
    .split("_")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ")
}

export function CertificateStatusBadge({ status }: { status: CertificateWorkflowStatus }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border px-2.5 py-1 text-xs font-semibold",
        certificateStatusClasses[status]
      )}
    >
      {normalizeStatusLabel(status)}
    </span>
  )
}

export function BlockchainStatusBadge({ status }: { status: BlockchainTxStatus }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border px-2.5 py-1 text-xs font-semibold",
        blockchainStatusClasses[status]
      )}
    >
      {normalizeStatusLabel(status)}
    </span>
  )
}
