"use client"

import type { ReactNode } from "react"
import { useEffect } from "react"
import { useQuery } from "@tanstack/react-query"
import { AlertTriangle, Coins, Copy, ExternalLink, Loader2, RefreshCcw } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { getAdminBlockchainStatus } from "@/lib/api/admin"
import { notifyError, notifySuccess } from "@/lib/notify"

function formatSol(value: number) {
  return `${value.toFixed(4)} SOL`
}

function formatLamports(value: number) {
  return value.toLocaleString("en-US")
}

export function AdminBlockchainPage() {
  const blockchainQuery = useQuery({
    queryKey: ["admin-blockchain"],
    queryFn: getAdminBlockchainStatus,
  })

  useEffect(() => {
    if (blockchainQuery.isError) {
      notifyError(blockchainQuery.error, "Failed to load Solana wallet status.")
    }
  }, [blockchainQuery.error, blockchainQuery.isError])

  const data = blockchainQuery.data

  async function copyValue(value: string, label: string) {
    try {
      await navigator.clipboard.writeText(value)
      notifySuccess("Copied", `${label} copied to clipboard.`)
    } catch (error) {
      notifyError(error, `Copy ${label} failed.`)
    }
  }

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-slate-200 bg-white px-5 py-6 shadow-sm">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-teal-700">
          Solana Operations
        </p>
        <div className="mt-2 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <h2 className="font-display text-3xl font-semibold text-slate-950">
              Blockchain balance
            </h2>
            <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600">
              Check the issuer wallet balance used for finalize and revoke transactions. Admin should top up before the balance drops too low.
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            className="gap-2 border-slate-200 text-slate-700"
            onClick={() => void blockchainQuery.refetch()}
            disabled={blockchainQuery.isFetching}
          >
            {blockchainQuery.isFetching ? <Loader2 className="animate-spin" size={16} /> : <RefreshCcw size={16} />}
            Refresh
          </Button>
        </div>
      </section>

      {data?.isLowBalance ? (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 px-5 py-4 text-amber-900 shadow-sm">
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 text-amber-600" size={18} />
            <div>
              <p className="text-sm font-semibold">Low Solana balance detected</p>
              <p className="mt-1 text-sm">
                Current balance is {formatSol(data.walletBalanceSol)}. Top up the issuer wallet before more blockchain issuance if it falls below {formatSol(data.lowBalanceThresholdSol)}.
              </p>
            </div>
          </div>
        </div>
      ) : null}

      <section className="grid gap-4 xl:grid-cols-[1.2fr_0.8fr]">
        <Card className="border-slate-200 bg-white shadow-sm">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-slate-950">
              <Coins size={20} className="text-teal-700" />
              Issuer wallet
            </CardTitle>
            <CardDescription>Wallet loaded from the backend signer keypair.</CardDescription>
          </CardHeader>
          <CardContent>
            {blockchainQuery.isLoading ? (
              <div className="flex h-40 items-center justify-center text-slate-500">
                <Loader2 className="mr-2 animate-spin" size={18} />
                Loading blockchain status...
              </div>
            ) : data ? (
              <div className="space-y-4">
                <div className="grid gap-4 md:grid-cols-2">
                  <MetricCard
                    label="Current balance"
                    value={formatSol(data.walletBalanceSol)}
                    detail={`${formatLamports(data.walletBalanceLamports)} lamports`}
                    tone={data.isLowBalance ? "warning" : "success"}
                  />
                  <MetricCard
                    label="Minimum threshold"
                    value={formatSol(data.lowBalanceThresholdSol)}
                    detail={data.isLowBalance ? "Top up recommended now" : "Balance is healthy"}
                    tone={data.isLowBalance ? "warning" : "neutral"}
                  />
                </div>

                <InfoRow
                  label="Issuer wallet address"
                  value={data.issuerWalletAddress}
                  action={
                    <div className="flex gap-2">
                      <ActionButton onClick={() => void copyValue(data.issuerWalletAddress, "Wallet address")}>
                        <Copy size={14} />
                        Copy
                      </ActionButton>
                      <ActionLink href={data.walletExplorerUrl}>
                        <ExternalLink size={14} />
                        Explorer
                      </ActionLink>
                    </div>
                  }
                />
                <InfoRow label="Network" value={data.network} />
                <InfoRow label="Cluster" value={data.cluster} />
                <InfoRow label="RPC URL" value={data.rpcUrl} mono />
                <InfoRow label="Issuer keypair path" value={data.issuerKeypairPath ?? "-"} mono />
              </div>
            ) : null}
          </CardContent>
        </Card>

        <Card className="border-slate-200 bg-white shadow-sm">
          <CardHeader>
            <CardTitle className="text-slate-950">Program status</CardTitle>
            <CardDescription>Deployment and signer readiness used by the backend.</CardDescription>
          </CardHeader>
          <CardContent>
            {blockchainQuery.isLoading ? (
              <div className="flex h-40 items-center justify-center text-slate-500">
                <Loader2 className="mr-2 animate-spin" size={18} />
                Loading program status...
              </div>
            ) : data ? (
              <div className="space-y-4">
                <div className="flex flex-wrap gap-2">
                  <Badge tone={data.deployed ? "success" : "danger"}>
                    {data.deployed ? "Program deployed" : "Program not deployed"}
                  </Badge>
                  <Badge tone={data.isConfigured ? "success" : "danger"}>
                    {data.isConfigured ? "Backend configured" : "Backend misconfigured"}
                  </Badge>
                  <Badge tone={data.hasLocalIssuerKeypair ? "success" : "danger"}>
                    {data.hasLocalIssuerKeypair ? "Issuer keypair found" : "Missing issuer keypair"}
                  </Badge>
                </div>

                <InfoRow
                  label="Program ID"
                  value={data.programId}
                  action={
                    <div className="flex gap-2">
                      <ActionButton onClick={() => void copyValue(data.programId, "Program ID")}>
                        <Copy size={14} />
                        Copy
                      </ActionButton>
                      <ActionLink href={data.programExplorerUrl}>
                        <ExternalLink size={14} />
                        Explorer
                      </ActionLink>
                    </div>
                  }
                />
                <InfoRow label="Program lamports" value={formatLamports(data.programLamports)} />
              </div>
            ) : null}
          </CardContent>
        </Card>
      </section>
    </div>
  )
}

function MetricCard({
  label,
  value,
  detail,
  tone,
}: {
  label: string
  value: string
  detail: string
  tone: "success" | "warning" | "neutral"
}) {
  const toneClasses =
    tone === "success"
      ? "border-emerald-200 bg-emerald-50"
      : tone === "warning"
        ? "border-amber-200 bg-amber-50"
        : "border-slate-200 bg-slate-50"

  return (
    <div className={`rounded-2xl border px-4 py-4 ${toneClasses}`}>
      <p className="text-sm font-medium text-slate-600">{label}</p>
      <p className="mt-2 text-2xl font-semibold text-slate-950">{value}</p>
      <p className="mt-1 text-xs text-slate-500">{detail}</p>
    </div>
  )
}

function InfoRow({
  label,
  value,
  action,
  mono = false,
}: {
  label: string
  value: string
  action?: ReactNode
  mono?: boolean
}) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-slate-500">{label}</p>
          <p className={`mt-2 break-all text-sm text-slate-900 ${mono ? "font-mono" : ""}`}>{value}</p>
        </div>
        {action}
      </div>
    </div>
  )
}

function ActionButton({
  children,
  onClick,
}: {
  children: ReactNode
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
    >
      {children}
    </button>
  )
}

function ActionLink({
  children,
  href,
}: {
  children: ReactNode
  href: string
}) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
    >
      {children}
    </a>
  )
}
