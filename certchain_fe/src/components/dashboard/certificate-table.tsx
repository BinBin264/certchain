"use client"

import { useRouter } from "next/navigation"

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { BlockchainStatusBadge, CertificateStatusBadge } from "@/components/dashboard/status-badge"
import { buttonVariants } from "@/components/ui/button"
import { getDashboardTheme } from "@/lib/dashboard-theme"
import { cn } from "@/lib/utils"
import type { DashboardCertificateRow, DashboardRole } from "@/types/dashboard"

interface CertificateTableProps {
  rows: DashboardCertificateRow[]
  role?: DashboardRole
  isLoading?: boolean
}

export function CertificateTable({ rows, role = "STAFF", isLoading = false }: CertificateTableProps) {
  const router = useRouter()
  const theme = getDashboardTheme(role)
  const showBlockchainStatus = role === "MANAGER"
  const getManagerAction = (row: DashboardCertificateRow) => {
    if (row.status === "PENDING_APPROVAL") {
      return {
        label: "Review",
        href: `/dashboard/certificates/${encodeURIComponent(row.id)}`,
        primary: true,
      }
    }

    if (row.status === "APPROVED" || row.status === "ISSUING") {
      return {
        label: "Finalize",
        href: `/dashboard/certificates/${encodeURIComponent(row.id)}/finalize`,
        primary: true,
      }
    }

    return {
      label: "View",
      href: `/dashboard/certificates/${encodeURIComponent(row.id)}`,
      primary: false,
    }
  }

  return (
    <Card className="border-slate-200 bg-white shadow-sm">
      <CardHeader className="flex flex-row items-center justify-between pb-3">
        <CardTitle className={`text-lg font-semibold ${theme.title}`}>Recent Certificates</CardTitle>
        <button
          type="button"
          onClick={() => router.push("/dashboard/certificates")}
          className={cn(buttonVariants({ variant: "outline", size: "sm" }), "border-slate-200 text-slate-700")}
        >
          View All
        </button>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <div className="space-y-2">
            {Array.from({ length: 5 }).map((_, idx) => (
              <div key={idx} className="h-10 animate-pulse rounded bg-slate-100" />
            ))}
          </div>
        ) : rows.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 px-4 py-8 text-center text-sm text-slate-500">
            {role === "MANAGER"
              ? "No certificates are ready for manager review or blockchain finalization."
              : "No certificates yet. Create a new certificate to start the issuance workflow."}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500">
                  <th className="px-2 py-3 font-semibold">Certificate ID</th>
                  <th className="px-2 py-3 font-semibold">Candidate Name</th>
                  <th className="px-2 py-3 font-semibold">Certificate Name</th>
                  <th className="px-2 py-3 font-semibold">Status</th>
                  <th className="px-2 py-3 font-semibold">Issued Date</th>
                  {showBlockchainStatus ? (
                    <th className="px-2 py-3 font-semibold">Blockchain Status</th>
                  ) : null}
                  <th className="px-2 py-3 font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => {
                  const managerAction = getManagerAction(row)
                  const actionHref =
                    role === "MANAGER"
                      ? managerAction.href
                      : `/dashboard/certificates/${encodeURIComponent(row.id)}`
                  const actionLabel = role === "MANAGER" ? managerAction.label : "View"
                  const actionClass =
                    role === "MANAGER" && managerAction.primary
                      ? cn(buttonVariants({ size: "sm" }), "h-8 text-xs", theme.button)
                      : cn(buttonVariants({ variant: "outline", size: "sm" }), "h-8 border-slate-200 text-xs")

                  return (
                    <tr key={row.id} className="border-b border-slate-100 hover:bg-slate-50/80">
                      <td className={`whitespace-nowrap px-2 py-3 font-medium ${theme.link.split(" ")[0]}`}>{row.id}</td>
                      <td className="whitespace-nowrap px-2 py-3 text-slate-700">{row.candidateName}</td>
                      <td className="whitespace-nowrap px-2 py-3 text-slate-700">{row.certificateName}</td>
                      <td className="whitespace-nowrap px-2 py-3">
                        <CertificateStatusBadge status={row.status} />
                      </td>
                      <td className="whitespace-nowrap px-2 py-3 text-slate-600">{row.issuedDate}</td>
                      {showBlockchainStatus ? (
                        <td className="whitespace-nowrap px-2 py-3">
                          <BlockchainStatusBadge status={row.blockchainStatus} />
                        </td>
                      ) : null}
                      <td className="whitespace-nowrap px-2 py-3">
                        <button type="button" onClick={() => router.push(actionHref)} className={actionClass}>
                          {actionLabel}
                        </button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
