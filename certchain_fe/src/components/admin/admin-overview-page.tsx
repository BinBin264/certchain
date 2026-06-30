"use client"

import { useEffect } from "react"
import { useQuery } from "@tanstack/react-query"
import { Building2, CreditCard, FileCheck2, UsersRound } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { getAdminSummary } from "@/lib/api/admin"
import { notifyError } from "@/lib/notify"
import { formatDateTime, formatVnd } from "./admin-format"

export function AdminOverviewPage() {
  const summaryQuery = useQuery({
    queryKey: ["admin-summary"],
    queryFn: getAdminSummary,
  })

  useEffect(() => {
    if (summaryQuery.isError) {
      notifyError(summaryQuery.error, "Failed to load admin summary.")
    }
  }, [summaryQuery.error, summaryQuery.isError])

  const stats = summaryQuery.data?.stats
  const metricCards = [
    {
      label: "Organizations",
      value: stats?.organizations ?? 0,
      detail: `${stats?.managers ?? 0} managers`,
      icon: Building2,
      tone: "teal",
    },
    {
      label: "Active Managers",
      value: stats?.activeManagers ?? 0,
      detail: `${stats?.disabledManagers ?? 0} disabled`,
      icon: UsersRound,
      tone: "green",
    },
    {
      label: "Issued Certificates",
      value: stats?.issuedCertificates ?? 0,
      detail: `${stats?.certificates ?? 0} total certificates`,
      icon: FileCheck2,
      tone: "blue",
    },
    {
      label: "Paid Revenue",
      value: formatVnd(stats?.revenueVnd ?? 0),
      detail: `${stats?.paidSlots ?? 0} slots credited`,
      icon: CreditCard,
      tone: "amber",
    },
  ]

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-slate-200 bg-white px-5 py-6 shadow-sm">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-teal-700">
          Platform Overview
        </p>
        <div className="mt-2 flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <h2 className="font-display text-3xl font-semibold text-slate-950">
              Admin dashboard
            </h2>
            <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600">
              Monitor issuer organizations, manager accounts, certificate volume, and SePay slot revenue from one place.
            </p>
          </div>
        </div>
      </section>

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {metricCards.map((item) => {
          const Icon = item.icon
          return (
            <Card key={item.label} className="border-slate-200 bg-white shadow-sm">
              <CardContent className="p-5">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="text-sm font-medium text-slate-500">{item.label}</p>
                    <p className="mt-2 text-2xl font-semibold text-slate-950">{item.value}</p>
                    <p className="mt-1 text-xs text-slate-500">{item.detail}</p>
                  </div>
                  <div className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-teal-50 text-teal-700">
                    <Icon size={19} />
                  </div>
                </div>
              </CardContent>
            </Card>
          )
        })}
      </section>

      <section className="grid gap-4 xl:grid-cols-2">
        <Card className="border-slate-200 bg-white shadow-sm">
          <CardHeader>
            <CardTitle className="text-slate-950">Recent managers</CardTitle>
            <CardDescription>Latest issuer manager accounts registered on the platform.</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[620px] text-left text-sm">
                <thead className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-2 py-3">Manager</th>
                    <th className="px-2 py-3">Organization</th>
                    <th className="px-2 py-3">Status</th>
                    <th className="px-2 py-3">Created</th>
                  </tr>
                </thead>
                <tbody>
                  {(summaryQuery.data?.recentManagers ?? []).map((manager) => (
                    <tr key={manager.id} className="border-b border-slate-100">
                      <td className="px-2 py-3">
                        <p className="font-semibold text-slate-900">{manager.fullName}</p>
                        <p className="text-xs text-slate-500">{manager.email}</p>
                      </td>
                      <td className="px-2 py-3 text-slate-600">{manager.organization?.name ?? "-"}</td>
                      <td className="px-2 py-3">
                        <StatusBadge status={manager.status} />
                      </td>
                      <td className="px-2 py-3 text-slate-600">{formatDateTime(manager.createdAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>

        <Card className="border-slate-200 bg-white shadow-sm">
          <CardHeader>
            <CardTitle className="text-slate-950">Recent payments</CardTitle>
            <CardDescription>Latest certificate slot purchase orders.</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[620px] text-left text-sm">
                <thead className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-2 py-3">Code</th>
                    <th className="px-2 py-3">Organization</th>
                    <th className="px-2 py-3">Amount</th>
                    <th className="px-2 py-3">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {(summaryQuery.data?.recentPayments ?? []).map((payment) => (
                    <tr key={payment.id} className="border-b border-slate-100">
                      <td className="px-2 py-3 font-mono text-xs font-semibold text-teal-700">{payment.paymentCode}</td>
                      <td className="px-2 py-3 text-slate-600">{payment.organization?.name ?? "-"}</td>
                      <td className="px-2 py-3 text-slate-600">{formatVnd(payment.amountVnd)}</td>
                      <td className="px-2 py-3">
                        <PaymentBadge status={payment.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      </section>
    </div>
  )
}

function StatusBadge({ status }: { status: string }) {
  if (status === "ACTIVE") return <Badge tone="success">Active</Badge>
  if (status === "DISABLED") return <Badge tone="danger">Disabled</Badge>
  return <Badge tone="warning">Pending</Badge>
}

function PaymentBadge({ status }: { status: string }) {
  if (status === "PAID") return <Badge tone="success">Paid</Badge>
  if (status === "PENDING") return <Badge tone="warning">Pending</Badge>
  return <Badge tone="neutral">{status}</Badge>
}
