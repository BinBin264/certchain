import { ShieldCheck, ShieldX, ShieldAlert, ShieldBan } from "lucide-react"

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import type { VerificationAnalytics } from "@/types/dashboard"

interface VerificationAnalyticsCardProps {
  analytics: VerificationAnalytics
  isLoading?: boolean
}

export function VerificationAnalyticsCard({
  analytics,
  isLoading = false,
}: VerificationAnalyticsCardProps) {
  if (isLoading) {
    return (
      <Card className="border-slate-200 bg-white shadow-sm">
        <CardHeader>
          <CardTitle className="text-lg font-semibold text-[#0F2D65]">Verification Analytics</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, idx) => (
            <div key={idx} className="h-20 animate-pulse rounded-xl bg-slate-100" />
          ))}
        </CardContent>
      </Card>
    )
  }

  return (
    <Card className="border-slate-200 bg-white shadow-sm">
      <CardHeader>
        <CardTitle className="text-lg font-semibold text-[#0F2D65]">Verification Analytics</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <article className="rounded-xl border border-slate-200 p-4">
          <p className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
            <ShieldCheck size={14} className="text-[#123B84]" />
            Total Requests
          </p>
          <p className="text-2xl font-semibold text-[#123B84]">{analytics.totalRequests.toLocaleString()}</p>
        </article>

        <article className="rounded-xl border border-emerald-200 bg-emerald-50/30 p-4">
          <p className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-emerald-700">
            <ShieldCheck size={14} />
            Valid
          </p>
          <p className="text-2xl font-semibold text-emerald-700">
            {analytics.validVerifications.toLocaleString()}
          </p>
        </article>

        <article className="rounded-xl border border-amber-200 bg-amber-50/30 p-4">
          <p className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-amber-700">
            <ShieldAlert size={14} />
            Invalid / Mismatch
          </p>
          <p className="text-2xl font-semibold text-amber-700">
            {analytics.invalidOrMismatch.toLocaleString()}
          </p>
        </article>

        <article className="rounded-xl border border-rose-200 bg-rose-50/30 p-4">
          <p className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-rose-700">
            <ShieldBan size={14} />
            Revoked Checks
          </p>
          <p className="text-2xl font-semibold text-rose-700">
            {analytics.revokedChecks.toLocaleString()}
          </p>
        </article>
      </CardContent>
    </Card>
  )
}
