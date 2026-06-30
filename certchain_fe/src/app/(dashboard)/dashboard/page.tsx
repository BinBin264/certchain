"use client"

import { useEffect, useMemo, useState } from "react"
import { useQuery } from "@tanstack/react-query"

import {
  BlockchainActivityCard,
  CertificateTable,
  StatCard,
} from "@/components/dashboard"
import { getDashboardSummary } from "@/lib/api/dashboard"
import { getAuthSession } from "@/lib/auth/session"
import { getDashboardTheme } from "@/lib/dashboard-theme"
import { notifyError } from "@/lib/notify"
import type { DashboardRole } from "@/types/dashboard"

export default function DashboardPage() {
  const [role, setRole] = useState<DashboardRole>("STAFF")
  const dashboardQuery = useQuery({
    queryKey: ["dashboard-summary"],
    queryFn: getDashboardSummary,
  })

  useEffect(() => {
    setRole(getAuthSession()?.user.role === "ISSUER_MANAGER" ? "MANAGER" : "STAFF")
  }, [])

  useEffect(() => {
    if (dashboardQuery.isError) {
      notifyError(dashboardQuery.error, "Failed to load dashboard.")
    }
  }, [dashboardQuery.error, dashboardQuery.isError])

  const data = dashboardQuery.data
  const isLoading = dashboardQuery.isLoading
  const showManagerPanels = role === "MANAGER"
  const theme = getDashboardTheme(role)
  const visibleStats = useMemo(() => {
    const stats = data?.stats ?? Array.from({ length: 5 }, (_, idx) => ({
      label: `Metric ${idx + 1}`,
      value: 0,
      delta: "Loading",
      accent: "gray" as const,
    }))

    if (role === "MANAGER") return stats

    return stats.filter((stat) => {
      const label = stat.label.toLowerCase()
      return !label.includes("blockchain") && !label.includes("slot")
    })
  }, [data?.stats, role])

  return (
    <div className="space-y-6">
      <section className="relative overflow-hidden rounded-2xl border border-slate-200 bg-white px-5 py-6 shadow-sm sm:px-6">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_1px_1px,rgba(15,45,101,0.08)_1px,transparent_0)] [background-size:22px_22px]" />
        <div className={`pointer-events-none absolute left-0 right-0 top-0 h-1 ${theme.topBar}`} />
        <div className="relative space-y-2">
          <p className={`text-xs font-semibold uppercase tracking-[0.2em] ${theme.eyebrow}`}>
            {theme.roleLabel}
          </p>
          <h2 className={`font-display text-2xl font-semibold sm:text-3xl ${theme.title}`}>
            Welcome back, {data?.organizationName ?? "Issuer Organization"}
          </h2>
          <p className="max-w-3xl text-sm leading-6 text-slate-600 sm:text-base">
            {role === "MANAGER"
              ? "Review submitted certificates, finalize blockchain issuance, manage staff, and control billing capacity."
              : "Create certificate drafts, upload files, run AI OCR, and submit records for manager approval."}
          </p>
        </div>
      </section>

      {dashboardQuery.isError ? (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {dashboardQuery.error instanceof Error
            ? dashboardQuery.error.message
            : "Dashboard API failed."}
        </div>
      ) : null}

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {visibleStats.map((stat) => (
          <StatCard
            key={stat.label}
            label={stat.label}
            value={stat.value}
            delta={stat.delta}
            accent={role === "MANAGER" && stat.accent === "navy" ? "red" : stat.accent}
            isLoading={isLoading}
          />
        ))}
      </section>

      <CertificateTable rows={data?.recentCertificates ?? []} role={role} isLoading={isLoading} />

      {showManagerPanels ? (
        <section className="grid gap-4">
          <BlockchainActivityCard items={data?.blockchainActivities ?? []} role={role} isLoading={isLoading} />
        </section>
      ) : null}
    </div>
  )
}

