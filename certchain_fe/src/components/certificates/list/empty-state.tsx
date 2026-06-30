import { FileSearch } from "lucide-react"

import { Button } from "@/components/ui/button"

interface EmptyStateProps {
  title?: string
  description?: string
  actionLabel?: string
  onAction?: () => void
}

export function EmptyState({
  title = "No certificates found",
  description = "Try adjusting your filters or create a new certificate to get started.",
  actionLabel = "Create your first certificate",
  onAction,
}: EmptyStateProps) {
  return (
    <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 px-5 py-12 text-center">
      <div className="mx-auto mb-4 inline-flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-slate-500">
        <FileSearch size={22} />
      </div>
      <h3 className="text-lg font-semibold text-slate-800">{title}</h3>
      <p className="mx-auto mt-2 max-w-lg text-sm text-slate-500">{description}</p>
      {onAction ? (
        <Button
          className="mt-5 h-10 rounded-xl bg-[#133A7C] text-white hover:bg-[#0F316A]"
          onClick={onAction}
        >
          {actionLabel}
        </Button>
      ) : null}
    </div>
  )
}
