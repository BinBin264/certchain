import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { cn } from "@/lib/utils"

interface StatCardProps {
  label: string
  value: number
  delta?: string
  accent?: "navy" | "red" | "green" | "gray"
  isLoading?: boolean
}

const accentMap: Record<NonNullable<StatCardProps["accent"]>, string> = {
  navy: "text-[#123B84]",
  red: "text-red-700",
  green: "text-emerald-600",
  gray: "text-slate-600",
}

export function StatCard({
  label,
  value,
  delta,
  accent = "navy",
  isLoading = false,
}: StatCardProps) {
  if (isLoading) {
    return (
      <Card className="border-slate-200 shadow-sm">
        <CardHeader className="pb-3">
          <div className="h-4 w-32 animate-pulse rounded bg-slate-200" />
        </CardHeader>
        <CardContent className="space-y-2">
          <div className="h-8 w-20 animate-pulse rounded bg-slate-200" />
          <div className="h-4 w-16 animate-pulse rounded bg-slate-200" />
        </CardContent>
      </Card>
    )
  }

  return (
    <Card className="border-slate-200 bg-white shadow-sm transition-all hover:shadow-md">
      <CardHeader className="pb-3">
        <CardTitle className="text-sm font-medium text-slate-600">{label}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-1">
        <p className={cn("font-display text-3xl font-semibold tracking-tight", accentMap[accent])}>
          {value.toLocaleString()}
        </p>
        <p className="text-xs font-medium text-slate-500">{delta ?? "No change"}</p>
      </CardContent>
    </Card>
  )
}
