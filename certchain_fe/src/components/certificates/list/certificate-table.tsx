"use client"

import type { MouseEvent } from "react"
import { useRouter } from "next/navigation"
import {
  Ellipsis,
  Eye,
  FileText,
  Link2,
  Pencil,
  Trash2,
  type LucideIcon,
} from "lucide-react"

import { BlockchainStatusBadge } from "@/components/certificates/list/blockchain-status-badge"
import { CertificateStatusBadge } from "@/components/certificates/list/certificate-status-badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { getDashboardTheme } from "@/lib/dashboard-theme"
import { cn } from "@/lib/utils"
import type { CertificateListItem, IssuerRole } from "@/types/certificate-list"

interface CertificateTableProps {
  rows: CertificateListItem[]
  role: IssuerRole
  isLoading?: boolean
  deletingId?: string | null
  onDeleteCertificate?: (row: CertificateListItem) => void
}

function formatIssueDate(value: string) {
  const date = new Date(value)

  if (Number.isNaN(date.getTime())) {
    return value
  }

  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(date)
}

export function CertificateTable({
  rows,
  role,
  isLoading = false,
  deletingId = null,
  onDeleteCertificate,
}: CertificateTableProps) {
  const router = useRouter()
  const theme = getDashboardTheme(role)

  const toDetail = (certificateId: string) => {
    router.push(`/dashboard/certificates/${encodeURIComponent(certificateId)}`)
  }

  const toFinalize = (certificateId: string) => {
    router.push(`/dashboard/certificates/${encodeURIComponent(certificateId)}/finalize`)
  }

  const toReview = (certificateId: string) => {
    router.push(`/dashboard/certificates/${encodeURIComponent(certificateId)}/review`)
  }

  const canDelete = (row: CertificateListItem) => {
    return (
      role === "STAFF" &&
      ["DRAFT", "PENDING_OCR", "PENDING_APPROVAL", "REJECTED"].includes(row.status) &&
      (row.blockchainStatus === "NOT_SUBMITTED" || row.blockchainStatus === "FAILED")
    )
  }

  const canEditOcrData = (row: CertificateListItem) => {
    return (
      role === "STAFF" &&
      ["DRAFT", "PENDING_OCR", "PENDING_APPROVAL", "REJECTED"].includes(row.status) &&
      (row.blockchainStatus === "NOT_SUBMITTED" || row.blockchainStatus === "FAILED")
    )
  }

  const stopRowAction = (event: MouseEvent<HTMLElement>) => {
    event.stopPropagation()
  }

  const getManagerAction = (row: CertificateListItem) => {
    if (row.status === "PENDING_APPROVAL") {
      return {
        icon: Eye,
        label: "Review",
        onClick: () => toDetail(row.id),
        tone: "manager" as const,
      }
    }

    if (row.status === "APPROVED" || row.status === "ISSUING") {
      return {
        icon: Link2,
        label: "Finalize",
        onClick: () => toFinalize(row.id),
        tone: "manager" as const,
      }
    }

    return {
      icon: Eye,
      label: "View",
      onClick: () => toDetail(row.id),
      tone: "default" as const,
    }
  }

  return (
    <Card className="border-slate-200 bg-white shadow-sm">
      <CardHeader className="pb-3">
        <CardTitle className={`text-lg font-semibold ${theme.title}`}>Certificates</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {isLoading ? (
          <LoadingSkeleton />
        ) : (
          <>
            <div className="hidden overflow-x-auto md:block">
              <table className="min-w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500">
                    <th className="px-2 py-3 font-semibold">Certificate ID</th>
                    <th className="px-2 py-3 font-semibold">Candidate Name</th>
                    <th className="px-2 py-3 font-semibold">Certificate Name</th>
                    <th className="px-2 py-3 font-semibold">Issuer</th>
                    <th className="px-2 py-3 font-semibold">Status</th>
                    <th className="px-2 py-3 font-semibold">Blockchain Status</th>
                    <th className="px-2 py-3 font-semibold">Issue Date</th>
                    <th className="px-2 py-3 font-semibold">Actions</th>
                  </tr>
                </thead>

                <tbody>
                  {rows.map((row) => {
                    const deleteDisabled = deletingId === row.id || !canDelete(row) || !onDeleteCertificate
                    const managerAction = getManagerAction(row)

                    return (
                      <tr
                        key={row.id}
                        className="cursor-pointer border-b border-slate-100 transition hover:bg-slate-50/80"
                        onClick={() => toDetail(row.id)}
                      >
                        <td className={`whitespace-nowrap px-2 py-3 font-semibold ${theme.link.split(" ")[0]}`}>
                          {row.id}
                        </td>
                        <td className="whitespace-nowrap px-2 py-3 text-slate-700">{row.candidateName}</td>
                        <td className="whitespace-nowrap px-2 py-3 text-slate-700">{row.certificateName}</td>
                        <td className="whitespace-nowrap px-2 py-3 text-slate-600">{row.issuer}</td>
                        <td className="whitespace-nowrap px-2 py-3">
                          <CertificateStatusBadge status={row.status} />
                        </td>
                        <td className="whitespace-nowrap px-2 py-3">
                          <BlockchainStatusBadge status={row.blockchainStatus} />
                        </td>
                        <td className="whitespace-nowrap px-2 py-3 text-slate-600">
                          {formatIssueDate(row.issueDate)}
                        </td>
                        <td className="whitespace-nowrap px-2 py-3" onClick={stopRowAction}>
                          <div className="flex items-center gap-1.5">
                            {role === "MANAGER" ? (
                              <ActionButton
                                icon={managerAction.icon}
                                label={managerAction.label}
                                onClick={managerAction.onClick}
                                tone={managerAction.tone}
                              />
                            ) : (
                              <ActionButton
                                icon={Eye}
                                label="View"
                                onClick={() => toDetail(row.id)}
                              />
                            )}

                            {role === "STAFF" ? (
                              <ActionButton
                                icon={Pencil}
                                label="Edit OCR"
                                onClick={() => toReview(row.id)}
                                disabled={!canEditOcrData(row)}
                              />
                            ) : null}

                            {role === "STAFF" ? (
                              <ActionButton
                                icon={Trash2}
                                label={deletingId === row.id ? "Deleting..." : "Delete"}
                                onClick={() => onDeleteCertificate?.(row)}
                                disabled={deleteDisabled}
                                destructive
                              />
                            ) : null}

                            {role === "STAFF" ? (
                              <details className="relative" onClick={stopRowAction}>
                                <summary className="flex h-8 cursor-pointer list-none items-center justify-center rounded-lg border border-slate-200 bg-white px-2 text-slate-600 transition hover:bg-slate-50">
                                  <Ellipsis size={14} />
                                </summary>
                                <div className="absolute right-0 z-10 mt-2 w-44 rounded-xl border border-slate-200 bg-white p-1 shadow-lg">
                                  <MenuAction label="View Detail" onClick={() => toDetail(row.id)} />
                                  <MenuAction
                                    label="Edit OCR Data"
                                    onClick={() => toReview(row.id)}
                                    disabled={!canEditOcrData(row)}
                                  />
                                  <MenuAction
                                    label={deletingId === row.id ? "Deleting..." : "Delete"}
                                    onClick={() => onDeleteCertificate?.(row)}
                                    disabled={deleteDisabled}
                                    destructive
                                  />
                                  <MenuAction
                                    label="Download PDF"
                                    onClick={() =>
                                      router.push(
                                        `/dashboard/certificates/${encodeURIComponent(row.id)}?download=1`
                                      )
                                    }
                                  />
                                  <MenuAction
                                    label="View Audit Trail"
                                    onClick={() =>
                                      router.push(
                                        `/dashboard/certificates/${encodeURIComponent(row.id)}?tab=audit`
                                      )
                                    }
                                  />
                                </div>
                              </details>
                            ) : null}
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>

            <div className="grid gap-3 md:hidden">
              {rows.map((row) => {
                const deleteDisabled = deletingId === row.id || !canDelete(row) || !onDeleteCertificate
                const managerAction = getManagerAction(row)

                return (
                  <article
                    key={row.id}
                    className="space-y-3 rounded-xl border border-slate-200 bg-white p-4"
                  >
                    <button
                      type="button"
                      className="w-full text-left"
                      onClick={() => toDetail(row.id)}
                    >
                      <p className={`text-sm font-semibold ${theme.link.split(" ")[0]}`}>{row.id}</p>
                      <p className="mt-1 text-sm text-slate-700">{row.candidateName}</p>
                      <p className="text-xs text-slate-500">{row.certificateName}</p>
                    </button>

                    <div className="flex flex-wrap gap-2">
                      <CertificateStatusBadge status={row.status} />
                      <BlockchainStatusBadge status={row.blockchainStatus} />
                    </div>

                    <dl className="grid grid-cols-2 gap-3 text-xs text-slate-500">
                      <div>
                        <dt className="font-semibold uppercase tracking-wide">Issuer</dt>
                        <dd className="mt-1 text-sm text-slate-700">{row.issuer}</dd>
                      </div>
                      <div>
                        <dt className="font-semibold uppercase tracking-wide">Issue Date</dt>
                        <dd className="mt-1 text-sm text-slate-700">{formatIssueDate(row.issueDate)}</dd>
                      </div>
                    </dl>

                    <div className="flex flex-wrap gap-2">
                      {role === "MANAGER" ? (
                        <ActionButton
                          icon={managerAction.icon}
                          label={managerAction.label}
                          onClick={managerAction.onClick}
                          tone={managerAction.tone}
                        />
                      ) : (
                        <ActionButton icon={Eye} label="View" onClick={() => toDetail(row.id)} />
                      )}
                      {role === "STAFF" ? (
                        <ActionButton
                          icon={Pencil}
                          label="Edit OCR"
                          onClick={() => toReview(row.id)}
                          disabled={!canEditOcrData(row)}
                        />
                      ) : null}
                      {role === "STAFF" ? (
                        <ActionButton
                          icon={Trash2}
                          label={deletingId === row.id ? "Deleting..." : "Delete"}
                          onClick={() => onDeleteCertificate?.(row)}
                          disabled={deleteDisabled}
                          destructive
                        />
                      ) : null}
                    </div>
                  </article>
                )
              })}
            </div>
          </>
        )}
      </CardContent>
    </Card>
  )
}

function LoadingSkeleton() {
  return (
    <div className="space-y-2">
      {Array.from({ length: 8 }).map((_, idx) => (
        <div key={idx} className="h-12 animate-pulse rounded bg-slate-100" />
      ))}
    </div>
  )
}

interface ActionButtonProps {
  icon: LucideIcon
  label: string
  onClick: () => void
  disabled?: boolean
  destructive?: boolean
  tone?: "default" | "manager"
}

function ActionButton({
  icon: Icon,
  label,
  onClick,
  disabled = false,
  destructive = false,
  tone = "default",
}: ActionButtonProps) {
  return (
    <Button
      type="button"
      size="sm"
      variant="outline"
      className={cn(
        "h-8 gap-1 rounded-lg border-slate-200 px-2.5 text-xs text-slate-700 hover:bg-slate-50",
        tone === "manager" &&
          "border-red-200 text-red-700 hover:bg-red-50 disabled:border-slate-200 disabled:text-slate-400",
        destructive &&
          "border-rose-200 text-rose-700 hover:bg-rose-50 disabled:border-slate-200 disabled:text-slate-400"
      )}
      onClick={onClick}
      disabled={disabled}
    >
      <Icon size={13} />
      {label}
    </Button>
  )
}

interface MenuActionProps {
  label: string
  onClick: () => void
  disabled?: boolean
  destructive?: boolean
}

function MenuAction({ label, onClick, disabled = false, destructive = false }: MenuActionProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={cn(
        "flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm text-slate-600 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:text-slate-400",
        destructive && "text-rose-700 hover:bg-rose-50"
      )}
    >
      {destructive ? (
        <Trash2 size={14} className="text-rose-500" />
      ) : (
        <FileText size={14} className="text-slate-400" />
      )}
      {label}
    </button>
  )
}
