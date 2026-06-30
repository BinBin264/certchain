"use client"

import { usePathname, useRouter } from "next/navigation"
import {
  type LucideIcon,
  Blocks,
  CreditCard,
  FileCheck2,
  FileCog,
  FilePlus2,
  LayoutDashboard,
  ScanSearch,
  Settings,
  Users,
  Shield,
} from "lucide-react"

import { cn } from "@/lib/utils"
import { getDashboardTheme } from "@/lib/dashboard-theme"
import type { DashboardNavItem, DashboardRole } from "@/types/dashboard"

interface SidebarProps {
  organizationName: string
  role: DashboardRole
  items: DashboardNavItem[]
  isOpen: boolean
  onClose: () => void
}

const iconMap: Record<string, LucideIcon> = {
  Dashboard: LayoutDashboard,
  Certificates: FileCheck2,
  "Create Certificate": FilePlus2,
  "OCR Review": ScanSearch,
  "Finalize Blockchain": Blocks,
  "Billing / Slots": CreditCard,
  "User Management": Users,
  "Staff Management": Users,
  Settings,
}

export function Sidebar({ organizationName, role, items, isOpen, onClose }: SidebarProps) {
  const pathname = usePathname()
  const router = useRouter()
  const theme = getDashboardTheme(role)
  const isManager = role === "MANAGER"
  const sidebarStyle = isManager
    ? { backgroundColor: "#450A0A", borderColor: "#7F1D1D" }
    : { backgroundColor: "#0E2A58", borderColor: "#17386F" }
  const activeHref = items
    .filter((item) => pathname === item.href || (item.href !== "/dashboard" && pathname.startsWith(item.href)))
    .sort((a, b) => b.href.length - a.href.length)[0]?.href

  return (
    <>
      <div
        className={cn(
          "fixed inset-0 z-40 bg-slate-900/40 transition-opacity lg:hidden",
          isOpen ? "opacity-100" : "pointer-events-none opacity-0"
        )}
        onClick={onClose}
        aria-hidden
      />

      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-50 flex w-72 flex-col border-r text-white shadow-xl transition-transform duration-200 lg:static lg:z-0 lg:translate-x-0 lg:shadow-none",
          theme.sidebar,
          isOpen ? "translate-x-0" : "-translate-x-full"
        )}
        style={sidebarStyle}
      >
        <div className="border-b border-white/10 px-5 py-4">
          <p className={cn("inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.2em]", theme.sidebarAccent)}>
            <Shield size={14} /> CertChain
          </p>
          <p className="mt-3 text-sm font-semibold text-white">{organizationName}</p>
          <span className="mt-2 inline-flex rounded-full bg-white/10 px-2.5 py-1 text-[11px] font-semibold text-slate-200">
            {theme.roleLabel}
          </span>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
          {items.map((item) => {
            const Icon = iconMap[item.label] ?? FileCog
            const active = item.href === activeHref

            return (
              <button
                type="button"
                key={item.label}
                onClick={() => {
                  onClose()
                  router.push(item.href)
                }}
                className={cn(
                  "flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-semibold transition",
                  active
                    ? "bg-white text-slate-950 shadow-sm"
                    : isManager
                      ? "text-red-100/85 hover:bg-white/10 hover:text-white"
                      : "text-sky-100/85 hover:bg-white/10 hover:text-white"
                )}
              >
                <Icon
                  size={17}
                  className={cn(
                    active
                      ? isManager
                        ? "text-red-700"
                        : "text-[#123B84]"
                      : isManager
                        ? "text-red-100/80"
                        : "text-sky-100/80"
                  )}
                />
                {item.label}
              </button>
            )
          })}
        </nav>
      </aside>
    </>
  )
}
