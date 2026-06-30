"use client"

import { useEffect } from "react"
import { useQuery } from "@tanstack/react-query"
import { CreditCard, Loader2, RadioTower } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { getAdminPayments } from "@/lib/api/admin"
import { notifyError } from "@/lib/notify"
import { formatDateTime, formatVnd } from "./admin-format"

export function AdminPaymentsPage() {
  const paymentsQuery = useQuery({
    queryKey: ["admin-payments"],
    queryFn: getAdminPayments,
  })

  useEffect(() => {
    if (paymentsQuery.isError) {
      notifyError(paymentsQuery.error, "Failed to load payment transactions.")
    }
  }, [paymentsQuery.error, paymentsQuery.isError])

  const purchases = paymentsQuery.data?.purchases ?? []
  const webhooks = paymentsQuery.data?.webhooks ?? []

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-slate-200 bg-white px-5 py-6 shadow-sm">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-teal-700">
          Payment Operations
        </p>
        <h2 className="mt-2 font-display text-3xl font-semibold text-slate-950">
          SePay transactions
        </h2>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600">
          Track certificate slot purchase orders and raw SePay IPN callbacks. Paid orders increase the issuer organization slot limit.
        </p>
      </section>

      <Card className="border-slate-200 bg-white shadow-sm">
        <CardHeader>
          <div className="flex items-center gap-3">
            <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-teal-50 text-teal-700">
              <CreditCard size={18} />
            </div>
            <div>
              <CardTitle className="text-slate-950">Slot purchase orders</CardTitle>
              <CardDescription>Orders created by issuer managers from Billing / Slots.</CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {paymentsQuery.isLoading ? (
            <div className="flex h-40 items-center justify-center text-slate-500">
              <Loader2 className="mr-2 animate-spin" size={18} />
              Loading payments...
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[980px] text-left text-sm">
                <thead className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-2 py-3">Payment code</th>
                    <th className="px-2 py-3">Organization</th>
                    <th className="px-2 py-3">Manager</th>
                    <th className="px-2 py-3">Amount</th>
                    <th className="px-2 py-3">Slots</th>
                    <th className="px-2 py-3">Status</th>
                    <th className="px-2 py-3">Created</th>
                    <th className="px-2 py-3">Paid</th>
                  </tr>
                </thead>
                <tbody>
                  {purchases.map((purchase) => (
                    <tr key={purchase.id} className="border-b border-slate-100 align-top">
                      <td className="px-2 py-3">
                        <p className="font-mono text-xs font-semibold text-teal-700">{purchase.paymentCode}</p>
                        <p className="mt-1 max-w-[180px] truncate text-xs text-slate-500">{purchase.sepayTransactionId ?? "-"}</p>
                      </td>
                      <td className="px-2 py-3">
                        <p className="font-semibold text-slate-800">{purchase.organization?.name ?? "-"}</p>
                        <p className="mt-1 font-mono text-xs text-slate-500">{purchase.organization?.code ?? "-"}</p>
                      </td>
                      <td className="px-2 py-3">
                        <p className="font-semibold text-slate-800">{purchase.createdBy?.fullName ?? "-"}</p>
                        <p className="mt-1 text-xs text-slate-500">{purchase.createdBy?.email ?? "-"}</p>
                      </td>
                      <td className="px-2 py-3 text-slate-700">{formatVnd(purchase.amountVnd)}</td>
                      <td className="px-2 py-3 text-slate-700">{purchase.slots}</td>
                      <td className="px-2 py-3">
                        <PaymentBadge status={purchase.status} />
                      </td>
                      <td className="px-2 py-3 text-slate-600">{formatDateTime(purchase.createdAt)}</td>
                      <td className="px-2 py-3 text-slate-600">{formatDateTime(purchase.paidAt)}</td>
                    </tr>
                  ))}
                  {purchases.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="px-2 py-10 text-center text-sm text-slate-500">
                        No slot purchase orders yet.
                      </td>
                    </tr>
                  ) : null}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      <Card className="border-slate-200 bg-white shadow-sm">
        <CardHeader>
          <div className="flex items-center gap-3">
            <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 text-amber-700">
              <RadioTower size={18} />
            </div>
            <div>
              <CardTitle className="text-slate-950">SePay IPN logs</CardTitle>
              <CardDescription>Raw payment notifications accepted by the backend webhook endpoint.</CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[980px] text-left text-sm">
              <thead className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-2 py-3">Transaction</th>
                  <th className="px-2 py-3">Organization</th>
                  <th className="px-2 py-3">Gateway</th>
                  <th className="px-2 py-3">Type</th>
                  <th className="px-2 py-3">Amount</th>
                  <th className="px-2 py-3">Content</th>
                  <th className="px-2 py-3">Received</th>
                </tr>
              </thead>
              <tbody>
                {webhooks.map((webhook) => (
                  <tr key={webhook.id} className="border-b border-slate-100 align-top">
                    <td className="px-2 py-3">
                      <p className="max-w-[180px] truncate font-mono text-xs font-semibold text-slate-800">
                        {webhook.sepayTransactionId}
                      </p>
                      <p className="mt-1 max-w-[180px] truncate text-xs text-slate-500">{webhook.referenceCode ?? "-"}</p>
                    </td>
                    <td className="px-2 py-3 text-slate-700">{webhook.organization?.name ?? "-"}</td>
                    <td className="px-2 py-3 text-slate-600">{webhook.gateway ?? "-"}</td>
                    <td className="px-2 py-3">
                      <Badge tone={webhook.transferType === "in" ? "success" : "neutral"}>
                        {webhook.transferType}
                      </Badge>
                    </td>
                    <td className="px-2 py-3 text-slate-700">{formatVnd(webhook.transferAmount)}</td>
                    <td className="px-2 py-3">
                      <p className="max-w-[240px] truncate text-slate-600">{webhook.content ?? "-"}</p>
                    </td>
                    <td className="px-2 py-3 text-slate-600">{formatDateTime(webhook.createdAt)}</td>
                  </tr>
                ))}
                {webhooks.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-2 py-10 text-center text-sm text-slate-500">
                      No SePay IPN logs yet.
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}

function PaymentBadge({ status }: { status: string }) {
  if (status === "PAID") return <Badge tone="success">Paid</Badge>
  if (status === "PENDING") return <Badge tone="warning">Pending</Badge>
  if (status === "CANCELLED") return <Badge tone="danger">Cancelled</Badge>
  return <Badge tone="neutral">{status}</Badge>
}
