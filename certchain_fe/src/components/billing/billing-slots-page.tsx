"use client"

import { useEffect, useMemo, useState } from "react"
import { useSearchParams } from "next/navigation"
import { Copy, CreditCard, RefreshCw, ShieldCheck } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import {
  confirmSandboxSlotPurchase,
  createSlotPurchase,
  getBillingSlotSummary,
  type BillingSlotSummary,
  type SlotPurchaseGatewayCheckout,
  type SlotPackage,
  type SlotPurchase,
} from "@/lib/api/billing"
import { getAuthSession } from "@/lib/auth/session"
import { notifyError, notifySuccess } from "@/lib/notify"
import { cn } from "@/lib/utils"

function formatCurrency(value: number) {
  return new Intl.NumberFormat("vi-VN", {
    style: "currency",
    currency: "VND",
    maximumFractionDigits: 0,
  }).format(value)
}

function formatDateTime(value?: string | null) {
  if (!value) return "-"
  const date = new Date(value)
  if (Number.isNaN(date.valueOf())) return value
  return date.toLocaleString()
}

export function BillingSlotsPage() {
  const [summary, setSummary] = useState<BillingSlotSummary | null>(null)
  const [selectedPackageCode, setSelectedPackageCode] = useState<SlotPackage["code"]>("STARTER")
  const [purchase, setPurchase] = useState<SlotPurchase | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [isCreating, setIsCreating] = useState(false)
  const [confirmedPaymentCode, setConfirmedPaymentCode] = useState<string | null>(null)
  const searchParams = useSearchParams()

  const isManager = getAuthSession()?.user.role === "ISSUER_MANAGER"
  const paymentState = searchParams.get("payment")
  const paymentCodeFromQuery = searchParams.get("code")

  const selectedPackage = useMemo(
    () => summary?.packages.find((item) => item.code === selectedPackageCode) ?? summary?.packages[0] ?? null,
    [selectedPackageCode, summary?.packages]
  )
  const activePurchaseForSelection = useMemo(
    () =>
      purchase?.status === "PENDING" && purchase.packageCode === selectedPackageCode
        ? purchase
        : null,
    [purchase, selectedPackageCode]
  )

  const checkoutButtonLabel = activePurchaseForSelection?.gatewayCheckout
    ? "Open SePay Checkout"
    : isCreating
      ? "Creating..."
      : "Create Payment & Open SePay"

  function submitGatewayCheckout(checkout: SlotPurchaseGatewayCheckout) {
    console.info("[CertChain] SePay checkout submit", {
      actionUrl: checkout.actionUrl,
      fields: checkout.fields,
    })

    const form = document.createElement("form")
    form.method = "POST"
    form.action = checkout.actionUrl
    form.style.display = "none"

    checkout.fields.forEach((field) => {
      const input = document.createElement("input")
      input.type = "hidden"
      input.name = field.name
      input.value = field.value
      form.appendChild(input)
    })

    document.body.appendChild(form)
    form.submit()
  }

  async function loadSummary() {
    setIsLoading(true)
    try {
      const nextSummary = await getBillingSlotSummary()
      setSummary(nextSummary)
      setPurchase((currentPurchase) => {
        if (currentPurchase?.status === "PAID") {
          return currentPurchase
        }

        const latestPendingPurchase =
          nextSummary.recentPurchases.find((item) => item.status === "PENDING") ?? null

        if (!currentPurchase) {
          return latestPendingPurchase
        }

        const refreshedCurrentPurchase = nextSummary.recentPurchases.find(
          (item) => item.id === currentPurchase.id
        )

        return refreshedCurrentPurchase ?? latestPendingPurchase ?? currentPurchase
      })
    } catch (error) {
      notifyError(error, "Failed to load billing slots.")
    } finally {
      setIsLoading(false)
    }
  }

  useEffect(() => {
    void loadSummary()
  }, [])

  useEffect(() => {
    if (paymentState !== "success" || !paymentCodeFromQuery) return
    if (confirmedPaymentCode === paymentCodeFromQuery) return

    setConfirmedPaymentCode(paymentCodeFromQuery)
    ;(async () => {
      try {
        const confirmedPurchase = await confirmSandboxSlotPurchase(paymentCodeFromQuery)
        setPurchase(confirmedPurchase)
        notifySuccess("SePay sandbox payment confirmed. Slots have been credited.")
        await loadSummary()
      } catch (error) {
        notifyError(error, "Payment returned success, but slot credit is still waiting for IPN.")
        await loadSummary()
      }
    })()
  }, [confirmedPaymentCode, paymentCodeFromQuery, paymentState])

  async function handleCreatePurchase() {
    setIsCreating(true)
    try {
      if (!selectedPackage) return
      if (activePurchaseForSelection?.gatewayCheckout) {
        submitGatewayCheckout(activePurchaseForSelection.gatewayCheckout)
        return
      }
      const nextPurchase = await createSlotPurchase(selectedPackage.code)
      setPurchase(nextPurchase)
      if (nextPurchase.gatewayCheckout) {
        notifySuccess("Payment order created. Redirecting to SePay checkout.")
        submitGatewayCheckout(nextPurchase.gatewayCheckout)
      } else {
        notifySuccess("Slot purchase created")
      }
      await loadSummary()
    } catch (error) {
      notifyError(error, "Failed to create SePay slot purchase.")
    } finally {
      setIsCreating(false)
    }
  }

  async function copy(value: string, label: string) {
    try {
      await navigator.clipboard.writeText(value)
      notifySuccess(`${label} copied`)
    } catch {
      notifyError(new Error("Copy failed."))
    }
  }

  if (!isManager) {
    return (
      <Card className="border-slate-200 bg-white shadow-sm">
        <CardContent className="p-6 text-sm text-slate-600">
          Only issuer managers can buy blockchain certificate slots.
        </CardContent>
      </Card>
    )
  }

  return (
    <div className="space-y-5">
      <section className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-semibold text-red-950 sm:text-3xl">
            Billing / Slots
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Buy more certificate slots before finalizing certificates on-chain.
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          className="h-10 rounded-xl border-slate-200 text-slate-700 hover:bg-slate-50"
          onClick={() => void loadSummary()}
          disabled={isLoading}
        >
          <RefreshCw size={16} className={cn("mr-2", isLoading ? "animate-spin" : null)} />
          Refresh
        </Button>
      </section>

      {paymentState ? (
        <Card className="border-slate-200 bg-white shadow-sm">
          <CardContent className="p-4 text-sm text-slate-700">
            <p className="font-semibold text-slate-900">
              {paymentState === "success"
                ? "Returned from SePay checkout"
                : paymentState === "cancel"
                  ? "SePay checkout was cancelled"
                  : "SePay checkout returned an error"}
            </p>
            <p className="mt-1 text-slate-500">
              {paymentCodeFromQuery ? `Payment code ${paymentCodeFromQuery}. ` : null}
              Slot credit is completed after SePay IPN is accepted by the backend. Refresh this page if the status has not updated yet.
            </p>
          </CardContent>
        </Card>
      ) : null}

      <div className="grid gap-4 md:grid-cols-3">
        <QuotaCard label="Total Slots" value={summary?.totalSlots ?? 0} />
        <QuotaCard label="Used On-chain" value={summary?.usedSlots ?? 0} />
        <QuotaCard label="Remaining" value={summary?.remainingSlots ?? 0} accent />
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_380px]">
        <Card className="border-slate-200 bg-white shadow-sm">
          <CardHeader className="space-y-1.5">
            <CardTitle className="text-base text-slate-900">Buy certificate slots</CardTitle>
            <CardDescription className="text-xs text-slate-500">
              SePay webhook will credit slots automatically after the bank transfer is received.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-3 md:grid-cols-3">
              {(summary?.packages ?? []).map((item) => (
                <button
                  key={item.code}
                  type="button"
                  className={cn(
                    "rounded-2xl border p-4 text-left transition",
                    selectedPackageCode === item.code
                      ? "border-red-500 bg-red-50 shadow-sm"
                      : "border-slate-200 bg-white hover:bg-slate-50"
                  )}
                  onClick={() => setSelectedPackageCode(item.code)}
                >
                  <p className="text-sm font-semibold text-slate-900">{item.name}</p>
                  <p className="mt-2 text-2xl font-semibold text-red-950">${item.amountUsd}</p>
                  <p className="mt-1 text-sm font-semibold text-red-700">{item.slots} cert slots</p>
                  <p className="mt-2 text-xs text-slate-500">{formatCurrency(item.amountVnd)}</p>
                </button>
              ))}
              {!summary?.packages.length ? (
                <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50 p-4 text-sm text-slate-500 md:col-span-3">
                  Loading slot packages...
                </div>
              ) : null}
            </div>

            <div className="grid gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-3">
              <InfoRow label="Selected package" value={selectedPackage?.name ?? "-"} />
              <InfoRow label="Slots credited" value={selectedPackage ? `${selectedPackage.slots}` : "-"} />
              <InfoRow label="Transfer amount" value={selectedPackage ? formatCurrency(selectedPackage.amountVnd) : "-"} />
            </div>

            <Button
              type="button"
              className="h-10 rounded-xl bg-red-700 text-white hover:bg-red-800"
              onClick={() => void handleCreatePurchase()}
              disabled={isCreating || !selectedPackage}
            >
              <CreditCard size={16} className="mr-2" />
              {checkoutButtonLabel}
            </Button>
          </CardContent>
        </Card>

        <Card className="border-slate-200 bg-white shadow-sm">
          <CardHeader className="space-y-1.5">
            <CardTitle className="text-base text-slate-900">Current payment</CardTitle>
            <CardDescription className="text-xs text-slate-500">
              SePay test mode already provides the hosted QR. Open checkout to continue the simulated payment flow.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {!purchase ? (
              <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50 p-4 text-sm text-slate-500">
                Create a SePay payment to generate a hosted checkout page.
              </div>
            ) : (
              <>
                <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3">
                  <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">Payment code</p>
                  <div className="mt-2 flex items-center justify-between gap-2">
                    <p className="font-mono text-sm font-semibold text-red-700">{purchase.paymentCode}</p>
                    <Button
                      type="button"
                      variant="outline"
                      className="h-9 rounded-xl border-slate-200"
                      onClick={() => void copy(purchase.paymentCode, "Payment code")}
                    >
                      <Copy size={14} />
                    </Button>
                  </div>
                </div>

                {purchase.gatewayCheckout ? (
                  <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-900">
                    Hosted SePay checkout is ready. Use the main payment button on the left to open or reopen the checkout flow for this package.
                  </div>
                ) : purchase.qrImageUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={purchase.qrImageUrl}
                    alt="SePay payment QR"
                    className="mx-auto h-64 w-64 rounded-2xl border border-slate-200 bg-white p-2"
                  />
                ) : (
                  <div className="rounded-2xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                    SePay checkout is not configured. Add merchant credentials or keep the legacy bank QR env to continue.
                  </div>
                )}

                <div className="grid gap-2 rounded-2xl border border-slate-200 bg-white p-3 text-xs">
                  <InfoRow label="Slots" value={`${purchase.slots}`} />
                  <InfoRow label="Package" value={purchase.packageCode ?? "-"} />
                  <InfoRow label="Amount" value={formatCurrency(purchase.amountVnd)} />
                  <InfoRow label="Expires" value={formatDateTime(purchase.expiresAt)} />
                </div>
              </>
            )}
          </CardContent>
        </Card>
      </div>

      <Card className="border-slate-200 bg-white shadow-sm">
        <CardHeader className="space-y-1.5">
          <CardTitle className="text-base text-slate-900">Recent slot purchases</CardTitle>
          <CardDescription className="text-xs text-slate-500">
            Paid purchases increase the organization slot quota.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-left text-sm">
              <thead className="border-b border-slate-200 text-xs uppercase tracking-[0.16em] text-slate-500">
                <tr>
                  <th className="px-2 py-3">Code</th>
                  <th className="px-2 py-3">Slots</th>
                  <th className="px-2 py-3">Amount</th>
                  <th className="px-2 py-3">Status</th>
                  <th className="px-2 py-3">Created</th>
                  <th className="px-2 py-3">Paid</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(summary?.recentPurchases ?? []).map((item) => (
                  <tr key={item.id}>
                    <td className="px-2 py-3 font-mono text-xs font-semibold text-red-700">{item.paymentCode}</td>
                    <td className="px-2 py-3 text-slate-700">{item.slots}</td>
                    <td className="px-2 py-3 text-slate-700">{formatCurrency(item.amountVnd)}</td>
                    <td className="px-2 py-3">
                      <StatusBadge status={item.status} />
                    </td>
                    <td className="px-2 py-3 text-xs text-slate-500">{formatDateTime(item.createdAt)}</td>
                    <td className="px-2 py-3 text-xs text-slate-500">{formatDateTime(item.paidAt)}</td>
                  </tr>
                ))}
                {!summary?.recentPurchases.length ? (
                  <tr>
                    <td className="px-2 py-6 text-center text-sm text-slate-500" colSpan={6}>
                      No slot purchases yet.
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

function QuotaCard({ label, value, accent }: { label: string; value: number; accent?: boolean }) {
  return (
    <Card className="border-slate-200 bg-white shadow-sm">
      <CardContent className="flex items-center justify-between gap-3 p-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">{label}</p>
          <p className="mt-2 text-3xl font-semibold text-red-950">{value}</p>
        </div>
        <div className={cn("inline-flex h-11 w-11 items-center justify-center rounded-2xl", accent ? "bg-red-100 text-red-700" : "bg-slate-100 text-slate-600")}>
          <ShieldCheck size={20} />
        </div>
      </CardContent>
    </Card>
  )
}

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-slate-500">{label}</span>
      <span className="font-semibold text-slate-800">{value}</span>
    </div>
  )
}

function StatusBadge({ status }: { status: SlotPurchase["status"] }) {
  const tone =
    status === "PAID"
      ? "success"
      : status === "PENDING"
        ? "warning"
        : status === "CANCELLED"
          ? "danger"
          : "neutral"

  return (
    <Badge tone={tone} className="rounded-lg">
      {status}
    </Badge>
  )
}
