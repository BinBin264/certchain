import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { getDashboardTheme } from "@/lib/dashboard-theme"
import type { DashboardRole } from "@/types/dashboard"

interface CertificateSummaryCardsProps {
  total: number
  pendingApproval: number
  issued: number
  revoked: number
  role?: DashboardRole
  isLoading?: boolean
}

export function CertificateSummaryCards({
  total,
  pendingApproval,
  issued,
  revoked,
  role = "STAFF",
  isLoading = false,
}: CertificateSummaryCardsProps) {
  const theme = getDashboardTheme(role)
  const stats = [
    { label: "Total", value: total, tone: theme.link.split(" ")[0] },
    { label: "Pending Approval", value: pendingApproval, tone: "text-amber-700" },
    { label: "Issued", value: issued, tone: "text-emerald-700" },
    { label: "Revoked", value: revoked, tone: "text-rose-700" },
  ]

  return (
    <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {stats.map((item) => (
        <Card key={item.label} className="border-slate-200 bg-white shadow-sm">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-slate-500">{item.label}</CardTitle>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <div className="h-8 w-20 animate-pulse rounded bg-slate-100" />
            ) : (
              <p className={`font-display text-3xl font-semibold ${item.tone}`}>
                {item.value.toLocaleString()}
              </p>
            )}
          </CardContent>
        </Card>
      ))}
    </section>
  )
}
