import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { BlockchainStatusBadge } from "@/components/dashboard/status-badge"
import { getDashboardTheme } from "@/lib/dashboard-theme"
import type { BlockchainActivityItem, DashboardRole } from "@/types/dashboard"

interface BlockchainActivityCardProps {
  items: BlockchainActivityItem[]
  role?: DashboardRole
  isLoading?: boolean
}

function shortenHash(hash: string) {
  if (hash.length <= 14) {
    return hash
  }
  return `${hash.slice(0, 8)}...${hash.slice(-6)}`
}

export function BlockchainActivityCard({
  items,
  role = "STAFF",
  isLoading = false,
}: BlockchainActivityCardProps) {
  const theme = getDashboardTheme(role)

  return (
    <Card className="border-slate-200 bg-white shadow-sm">
      <CardHeader>
        <CardTitle className={`text-lg font-semibold ${theme.title}`}>Blockchain Activity</CardTitle>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <div className="space-y-2">
            {Array.from({ length: 3 }).map((_, idx) => (
              <div key={idx} className="h-14 animate-pulse rounded bg-slate-100" />
            ))}
          </div>
        ) : items.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 px-4 py-6 text-center text-sm text-slate-500">
            No recent blockchain finalize transactions.
          </div>
        ) : (
          <ul className="space-y-3">
            {items.map((item) => (
              <li key={`${item.certificateId}-${item.txHash}`} className="rounded-xl border border-slate-200 p-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="space-y-1">
                    <p className={`text-sm font-semibold ${theme.link.split(" ")[0]}`}>{item.certificateId}</p>
                    <p className="font-mono text-xs text-slate-500">{shortenHash(item.txHash)}</p>
                    <p className="text-xs text-slate-400">{item.timestamp}</p>
                  </div>
                  <BlockchainStatusBadge status={item.status} />
                </div>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  )
}
