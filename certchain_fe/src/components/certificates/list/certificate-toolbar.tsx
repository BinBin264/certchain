import { Search, RotateCcw } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { getDashboardTheme } from "@/lib/dashboard-theme"
import type { DashboardRole } from "@/types/dashboard"
import type { BlockchainStatus, CertificateFilters, CertificateStatus } from "@/types/certificate-list"

interface CertificateToolbarProps {
  filters: CertificateFilters
  onFiltersChange: (next: CertificateFilters) => void
  onResetFilters: () => void
  onCreateCertificate: () => void
  onExport: () => void
  role: DashboardRole
  isLoading?: boolean
}

const certificateStatusOptions: Array<{ label: string; value: "ALL" | CertificateStatus }> = [
  { label: "All Statuses", value: "ALL" },
  { label: "Draft", value: "DRAFT" },
  { label: "Pending OCR", value: "PENDING_OCR" },
  { label: "Pending Approval", value: "PENDING_APPROVAL" },
  { label: "Approved", value: "APPROVED" },
  { label: "Issuing", value: "ISSUING" },
  { label: "Issued", value: "ISSUED" },
  { label: "Revoked", value: "REVOKED" },
  { label: "Rejected", value: "REJECTED" },
]

const blockchainStatusOptions: Array<{ label: string; value: "ALL" | BlockchainStatus }> = [
  { label: "All Blockchain States", value: "ALL" },
  { label: "Not Submitted", value: "NOT_SUBMITTED" },
  { label: "Pending", value: "PENDING" },
  { label: "Confirmed", value: "CONFIRMED" },
  { label: "Failed", value: "FAILED" },
]

export function CertificateToolbar({
  filters,
  onFiltersChange,
  onResetFilters,
  onCreateCertificate,
  onExport,
  role,
  isLoading = false,
}: CertificateToolbarProps) {
  const theme = getDashboardTheme(role)

  if (isLoading) {
    return (
      <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="h-11 animate-pulse rounded bg-slate-100" />
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, idx) => (
            <div key={idx} className="h-10 animate-pulse rounded bg-slate-100" />
          ))}
        </div>
      </div>
    )
  }

  return (
    <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className={`font-display text-2xl font-semibold ${theme.title}`}>Certificate List</h2>
          <p className="text-sm text-slate-500">
            {role === "MANAGER"
              ? "Review approved records and finalize certificate hashes to blockchain."
              : "View, search, filter, and manage draft certificates before approval."}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            className="border-slate-200 text-slate-700 hover:bg-slate-50"
            onClick={onExport}
          >
            Export
          </Button>
          {role === "STAFF" ? (
            <Button className={theme.button} onClick={onCreateCertificate}>
              Create Certificate
            </Button>
          ) : null}
        </div>
      </div>

      <div className="grid gap-3 lg:grid-cols-12">
        <div className="relative lg:col-span-5">
          <Search
            size={16}
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
          />
          <Input
            value={filters.search}
            onChange={(event) => onFiltersChange({ ...filters, search: event.target.value })}
            placeholder="Search by certificate ID, candidate name, or certificate name"
            className="h-10 rounded-xl border-slate-200 bg-slate-50 pl-9"
          />
        </div>

        <select
          className="h-10 rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-700 lg:col-span-2"
          value={filters.status}
          onChange={(event) =>
            onFiltersChange({
              ...filters,
              status: event.target.value as CertificateFilters["status"],
            })
          }
        >
          {certificateStatusOptions.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>

        <select
          className="h-10 rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-700 lg:col-span-2"
          value={filters.blockchainStatus}
          onChange={(event) =>
            onFiltersChange({
              ...filters,
              blockchainStatus: event.target.value as CertificateFilters["blockchainStatus"],
            })
          }
        >
          {blockchainStatusOptions.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>

        <Input
          type="date"
          className="h-10 rounded-xl border-slate-200 bg-white lg:col-span-2"
          value={filters.issueDate}
          onChange={(event) => onFiltersChange({ ...filters, issueDate: event.target.value })}
        />

        <Button
          variant="outline"
          className="h-10 rounded-xl border-slate-200 text-slate-700 hover:bg-slate-50 lg:col-span-1"
          onClick={onResetFilters}
        >
          <RotateCcw size={14} className="mr-1.5" />
          Reset
        </Button>
      </div>
    </section>
  )
}
