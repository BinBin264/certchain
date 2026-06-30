import { cn } from "@/lib/utils"
import type { BlockchainStatus } from "@/types/certificate-list"

const toneMap: Record<BlockchainStatus, string> = {
  NOT_SUBMITTED: "border-slate-200 bg-slate-100 text-slate-700",
  PENDING: "border-amber-200 bg-amber-50 text-amber-700",
  CONFIRMED: "border-emerald-200 bg-emerald-50 text-emerald-700",
  FAILED: "border-rose-200 bg-rose-50 text-rose-700",
}

function labelize(status: string) {
  return status
    .toLowerCase()
    .split("_")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ")
}

export function BlockchainStatusBadge({ status }: { status: BlockchainStatus }) {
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
