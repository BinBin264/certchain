import { cn } from "@/lib/utils"
import type { CertificateStatus } from "@/types/certificate-list"

const toneMap: Record<CertificateStatus, string> = {
  DRAFT: "border-slate-200 bg-slate-100 text-slate-700",
  PENDING_OCR: "border-amber-200 bg-amber-50 text-amber-700",
  PENDING_APPROVAL: "border-orange-200 bg-orange-50 text-orange-700",
  APPROVED: "border-blue-200 bg-blue-50 text-blue-700",
  ISSUING: "border-indigo-200 bg-indigo-50 text-indigo-700",
  ISSUED: "border-emerald-200 bg-emerald-50 text-emerald-700",
  REVOKED: "border-rose-200 bg-rose-50 text-rose-700",
  REJECTED: "border-red-200 bg-red-50 text-red-700",
}

function labelize(status: string) {
  return status
    .toLowerCase()
    .split("_")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ")
}

export function CertificateStatusBadge({ status }: { status: CertificateStatus }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border px-2.5 py-1 text-xs font-semibold",
        toneMap[status]
      )}
    >
      {labelize(status)}
    </span>
  )
}
