"use client"

import { usePathname, useRouter } from "next/navigation"
import { CheckCircle2, LayoutDashboard, ShieldCheck } from "lucide-react"

import { cn } from "@/lib/utils"

const items = [
  {
    href: "/dashboard",
    label: "Overview",
    icon: LayoutDashboard,
  },
  {
    href: "/dashboard/certificates",
    label: "Certificates",
    icon: CheckCircle2,
  },
  {
    href: "/verify",
    label: "Public Verify",
    icon: ShieldCheck,
  },
]

export function DashboardSidebar() {
  const pathname = usePathname()
  const router = useRouter()

  return (
    <aside className="w-full rounded-xl border border-border bg-card p-4 lg:w-64 lg:sticky lg:top-24 lg:self-start">
      <p className="px-2 pb-3 text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">
        Issuer Area
      </p>
      <nav className="space-y-1">
        {items.map((item) => {
          const isActive =
            pathname === item.href ||
            (item.href !== "/dashboard" && pathname.startsWith(item.href))
          const Icon = item.icon

          return (
            <button
              type="button"
              key={item.href}
              onClick={() => router.push(item.href)}
              className={cn(
                "flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm font-medium transition-colors",
                isActive
                  ? "bg-primary/10 text-primary"
                  : "text-foreground/75 hover:bg-primary/5 hover:text-foreground"
              )}
            >
              <Icon size={16} />
              {item.label}
            </button>
          )
        })}
      </nav>
    </aside>
  )
}
