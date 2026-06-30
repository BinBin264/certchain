"use client"

import { useRouter } from "next/navigation"
import { Menu, Bell, Search, ChevronDown } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { clearAuthSession } from "@/lib/auth/session"
import { getDashboardTheme } from "@/lib/dashboard-theme"
import type { DashboardRole } from "@/types/dashboard"

interface HeaderProps {
  title: string
  organizationName: string
  role: DashboardRole
  onOpenSidebar: () => void
}

export function Header({ title, organizationName, role, onOpenSidebar }: HeaderProps) {
  const router = useRouter()
  const theme = getDashboardTheme(role)

  function handleSignOut() {
    clearAuthSession()
    router.replace("/login")
  }

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/90 px-4 py-3 backdrop-blur lg:px-6">
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2">
          <Button
            variant="ghost"
            size="sm"
            className="h-9 w-9 p-0 text-slate-600 lg:hidden"
            onClick={onOpenSidebar}
            aria-label="Open sidebar"
          >
            <Menu size={18} />
          </Button>
          <div className="min-w-0">
            <h1 className={`truncate font-display text-xl font-semibold ${theme.title}`}>{title}</h1>
            <p className="truncate text-xs text-slate-500">{theme.roleLabel}</p>
          </div>
        </div>

        <div className="hidden w-full max-w-sm items-center lg:flex">
          <div className="relative w-full">
            <Search
              size={16}
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
            />
            <Input
              placeholder="Search certificates, candidate, tx hash..."
              className="h-10 rounded-xl border-slate-200 bg-slate-50 pl-9 text-sm placeholder:text-slate-400"
            />
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            className="relative h-9 w-9 rounded-xl border-slate-200 p-0 text-slate-600"
            aria-label="Notifications"
          >
            <Bell size={16} />
            <span className={`absolute right-1.5 top-1.5 h-2 w-2 rounded-full ${theme.notify}`} />
          </Button>

          <details className="relative hidden lg:block">
            <summary className="flex list-none cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5">
              <div className="text-right">
                <p className="text-xs font-semibold text-slate-700">{organizationName}</p>
                <p className="text-[11px] text-slate-500">{role}</p>
              </div>
              <span className={`inline-flex h-8 w-8 items-center justify-center rounded-full text-xs font-semibold text-white ${theme.avatar}`}>
                CN
              </span>
              <ChevronDown size={14} className="text-slate-500" />
            </summary>
            <div className="absolute right-0 mt-2 w-44 rounded-xl border border-slate-200 bg-white p-1 shadow-lg">
              <button
                type="button"
                onClick={() => router.push("/dashboard/profile")}
                className="block w-full rounded-lg px-3 py-2 text-left text-sm text-slate-600 hover:bg-slate-50"
              >
                Profile
              </button>
              <button
                type="button"
                onClick={() => router.push("/dashboard/security")}
                className="block w-full rounded-lg px-3 py-2 text-left text-sm text-slate-600 hover:bg-slate-50"
              >
                Security
              </button>
              <button
                type="button"
                onClick={handleSignOut}
                className="block w-full rounded-lg px-3 py-2 text-left text-sm text-red-600 hover:bg-red-50"
              >
                Sign out
              </button>
            </div>
          </details>
        </div>
      </div>

      <div className="mt-3 lg:hidden">
        <div className="relative">
          <Search
            size={16}
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
          />
          <Input
            placeholder="Search certificates, candidate, tx hash..."
            className="h-10 rounded-xl border-slate-200 bg-slate-50 pl-9 text-sm placeholder:text-slate-400"
          />
        </div>
      </div>
    </header>
  )
}
