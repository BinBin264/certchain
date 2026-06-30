"use client"

import { useEffect, useMemo, useState } from "react"
import { useRouter } from "next/navigation"
import { useQueryClient } from "@tanstack/react-query"

import { useQueryCertificates } from "@/hooks/query/useQueryCertificates"
import { deleteCertificate } from "@/lib/api/certificates"
import { getAuthSession } from "@/lib/auth/session"
import { notifyError, notifySuccess } from "@/lib/notify"
import type {
  CertificateFilters,
  CertificateListItem,
  IssuerRole,
} from "@/types/certificate-list"

import { CertificateSummaryCards } from "./certificate-summary-cards"
import { CertificateTable } from "./certificate-table"
import { CertificateToolbar } from "./certificate-toolbar"
import { EmptyState } from "./empty-state"
import { PaginationControls } from "./pagination-controls"

interface CertificateListPageProps {
  role?: IssuerRole
  initialData?: CertificateListItem[]
}

const defaultFilters: CertificateFilters = {
  search: "",
  status: "ALL",
  blockchainStatus: "ALL",
  issueDate: "",
}

const defaultPageSize = 10

/** Certificate list page dành cho issuer dashboard, backed by live API data. */
export function CertificateListPage({
  role,
  initialData,
}: CertificateListPageProps) {
  const router = useRouter()
  const queryClient = useQueryClient()
  const [deletingId, setDeletingId] = useState<string | null>(null)

  const {
    data: queryData = [],
    isLoading,
    isError,
    error,
  } = useQueryCertificates()
  const sourceData = initialData ?? queryData
  const resolvedRole: IssuerRole = useMemo(() => {
    if (role) return role
    return getAuthSession()?.user.role === "ISSUER_STAFF" ? "STAFF" : "MANAGER"
  }, [role])

  useEffect(() => {
    if (!isError) return
    const message = error instanceof Error ? error.message : "Failed to load certificates."
    notifyError(new Error(message))
  }, [isError, error])

  const [filters, setFilters] = useState<CertificateFilters>(defaultFilters)
  const [currentPage, setCurrentPage] = useState(1)
  const [pageSize, setPageSize] = useState(defaultPageSize)

  const filteredCertificates = useMemo(() => {
    const normalizedSearch = filters.search.trim().toLowerCase()

    return sourceData.filter((item) => {
      const matchesSearch =
        normalizedSearch.length === 0 ||
        [item.id, item.candidateName, item.certificateName].some((value) =>
          value.toLowerCase().includes(normalizedSearch)
        )

      const matchesStatus = filters.status === "ALL" || item.status === filters.status

      const matchesBlockchain =
        filters.blockchainStatus === "ALL" || item.blockchainStatus === filters.blockchainStatus

      const matchesIssueDate = !filters.issueDate || item.issueDate === filters.issueDate

      return matchesSearch && matchesStatus && matchesBlockchain && matchesIssueDate
    })
  }, [filters, sourceData])

  const summary = useMemo(
    () => ({
      total: filteredCertificates.length,
      pendingApproval: filteredCertificates.filter((item) => item.status === "PENDING_APPROVAL").length,
      issued: filteredCertificates.filter((item) => item.status === "ISSUED").length,
      revoked: filteredCertificates.filter((item) => item.status === "REVOKED").length,
    }),
    [filteredCertificates]
  )

  const totalPages = Math.max(1, Math.ceil(filteredCertificates.length / pageSize))
  const safeCurrentPage = Math.min(currentPage, totalPages)

  const paginatedRows = useMemo(() => {
    const start = (safeCurrentPage - 1) * pageSize
    return filteredCertificates.slice(start, start + pageSize)
  }, [filteredCertificates, pageSize, safeCurrentPage])

  const handleFiltersChange = (next: CertificateFilters) => {
    setFilters(next)
    setCurrentPage(1)
  }

  const handleResetFilters = () => {
    setFilters(defaultFilters)
    setCurrentPage(1)
  }

  const handlePageChange = (page: number) => {
    setCurrentPage(Math.min(Math.max(page, 1), totalPages))
  }

  const handlePageSizeChange = (size: number) => {
    setPageSize(size)
    setCurrentPage(1)
  }

  const handleCreateCertificate = () => {
    router.push("/dashboard/certificates/new")
  }

  const handleDeleteCertificate = async (certificateId: string) => {
    const confirmed = window.confirm(
      `Delete certificate ${certificateId}? This removes the draft record and uploaded file. This cannot be undone.`
    )
    if (!confirmed) return

    setDeletingId(certificateId)
    try {
      await deleteCertificate(certificateId)
      notifySuccess("Certificate deleted")
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["certificates"] }),
        queryClient.invalidateQueries({ queryKey: ["dashboard-summary"] }),
      ])
    } catch (error) {
      notifyError(error, "Delete certificate failed.")
    } finally {
      setDeletingId(null)
    }
  }

  const handleExport = () => {
    const header = [
      "Certificate ID",
      "Candidate Name",
      "Certificate Name",
      "Issuer",
      "Status",
      "Blockchain Status",
      "Issue Date",
    ]

    const rows = filteredCertificates.map((item) => [
      item.id,
      item.candidateName,
      item.certificateName,
      item.issuer,
      item.status,
      item.blockchainStatus,
      item.issueDate,
    ])

    const escapeCell = (value: string) => `"${value.replaceAll('"', '""')}"`
    const csvContent = [header, ...rows]
      .map((line) => line.map((cell) => escapeCell(cell)).join(","))
      .join("\n")

    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" })
    const url = URL.createObjectURL(blob)
    const link = document.createElement("a")
    link.href = url
    link.download = "certchain-certificates.csv"
    link.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="space-y-4">
      {isError ? (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error instanceof Error ? error.message : "Failed to load certificates."}
        </div>
      ) : null}

      <CertificateToolbar
        filters={filters}
        onFiltersChange={handleFiltersChange}
        onResetFilters={handleResetFilters}
        onCreateCertificate={handleCreateCertificate}
        onExport={handleExport}
        role={resolvedRole}
        isLoading={isLoading}
      />

      <CertificateSummaryCards
        total={summary.total}
        pendingApproval={summary.pendingApproval}
        issued={summary.issued}
        revoked={summary.revoked}
        role={resolvedRole}
        isLoading={isLoading}
      />

      {!isLoading && filteredCertificates.length === 0 ? (
        resolvedRole === "STAFF" ? (
          <EmptyState onAction={handleCreateCertificate} />
        ) : (
          <EmptyState
            title="No certificates ready for manager action"
            description="When staff submits certificates or approved records are ready, they will appear here for approval and blockchain finalization."
          />
        )
      ) : (
        <>
          <CertificateTable
            rows={paginatedRows}
            role={resolvedRole}
            isLoading={isLoading}
            deletingId={deletingId}
            onDeleteCertificate={(row) => void handleDeleteCertificate(row.id)}
          />
          {!isLoading ? (
            <PaginationControls
              currentPage={safeCurrentPage}
              totalPages={totalPages}
              pageSize={pageSize}
              totalItems={filteredCertificates.length}
              onPageChange={handlePageChange}
              onPageSizeChange={handlePageSizeChange}
            />
          ) : null}
        </>
      )}
    </div>
  )
}
