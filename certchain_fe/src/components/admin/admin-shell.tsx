"use client"

import type { ReactNode } from "react"
import { usePathname, useRouter } from "next/navigation"
import { useEffect, useMemo, useState } from "react"
import {
  Coins,
  Building2,
  CreditCard,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquareText,
  ShieldCheck,
  UsersRound,
  X,
} from "lucide-react"

import { Button } from "@/components/ui/button"
import { clearAuthSession, getAuthSession } from "@/lib/auth/session"
import { cn } from "@/lib/utils"
import type { LoginResponse } from "@/types/auth"

interface AdminShellProps {
  children: ReactNode
}

const navItems = [
  { label: "Overview", href: "/admin", icon: LayoutDashboard },
  { label: "Managers", href: "/admin/managers", icon: UsersRound },
  { label: "Payments", href: "/admin/payments", icon: CreditCard },
  { label: "Blockchain", href: "/admin/blockchain", icon: Coins },
  { label: "Prompts", href: "/admin/prompts", icon: MessageSquareText },
]

export function AdminShell({ children }: AdminShellProps) {
  const router = useRouter()
  const pathname = usePathname()
  const [session, setSession] = useState<LoginResponse | null>(null)
  const [checked, setChecked] = useState(false)
  const [sidebarOpen, setSidebarOpen] = useState(false)

  useEffect(() => {
    const current = getAuthSession()

    if (!current?.accessToken) {
      const next = encodeURIComponent(`${pathname}${typeof window !== "undefined" ? window.location.search : ""}`)
      router.replace(`/admin-login?next=${next}`)
      setChecked(true)
      return
    }

    if (current.user.role !== "ADMIN") {
      router.replace("/dashboard")
      setChecked(true)
      return
    }

    setSession(current)
    setChecked(true)
  }, [pathname, router])

  const activeHref = useMemo(() => {
    return navItems
      .filter((item) => pathname === item.href || (item.href !== "/admin" && pathname.startsWith(item.href)))
      .sort((a, b) => b.href.length - a.href.length)[0]?.href
  }, [pathname])

  function handleLogout() {
    clearAuthSession()
    router.replace("/admin-login")
  }

  if (!checked || session?.user.role !== "ADMIN") {
    return <div className="min-h-screen bg-[#F5F7FA]" />
  }

  return (
    <div className="min-h-screen bg-[#F5F7FA] text-slate-950">
      {sidebarOpen ? (
        <button
          type="button"
          aria-label="Close admin menu"
          className="fixed inset-0 z-40 bg-slate-950/40 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      ) : null}

      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-50 flex w-72 flex-col border-r border-slate-800 bg-slate-950 text-slate-100 transition-transform duration-200 lg:translate-x-0",
          sidebarOpen ? "translate-x-0" : "-translate-x-full"
        )}
      >
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
          <div>
            <p className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.2em] text-teal-300">
              <ShieldCheck size={14} />
              CertChain
            </p>
            <p className="mt-3 text-sm font-semibold text-white">Platform Admin</p>
          </div>
          <button
            type="button"
            className="rounded-lg p-2 text-slate-300 hover:bg-white/10 hover:text-white lg:hidden"
            onClick={() => setSidebarOpen(false)}
            aria-label="Close admin menu"
          >
            <X size={18} />
          </button>
        </div>

        <nav className="flex-1 space-y-1 px-3 py-4">
          {navItems.map((item) => {
            const Icon = item.icon
            const active = activeHref === item.href

            return (
              <button
                type="button"
                key={item.href}
                onClick={() => {
                  setSidebarOpen(false)
                  router.push(item.href)
                }}
                className={cn(
                  "flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-semibold transition",
                  active
                    ? "bg-white text-slate-950"
                    : "text-slate-300 hover:bg-white/10 hover:text-white"
                )}
              >
                <Icon size={17} className={active ? "text-teal-700" : "text-slate-300"} />
                {item.label}
              </button>
            )
          })}
        </nav>

        <div className="border-t border-white/10 p-4">
          <div className="rounded-xl border border-white/10 bg-white/5 p-3">
            <p className="text-sm font-semibold text-white">{session.user.fullName}</p>
            <p className="mt-1 break-all text-xs text-slate-300">{session.user.email}</p>
          </div>
          <Button
            type="button"
            variant="ghost"
            className="mt-3 w-full justify-start gap-2 text-slate-200 hover:bg-white/10 hover:text-white"
            onClick={handleLogout}
          >
            <LogOut size={16} />
            Sign out
          </Button>
        </div>
      </aside>

      <div className="lg:pl-72">
        <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/90 backdrop-blur">
          <div className="flex h-16 items-center justify-between px-4 sm:px-6">
            <div className="flex items-center gap-3">
              <button
                type="button"
                className="rounded-lg border border-slate-200 p-2 text-slate-700 lg:hidden"
                onClick={() => setSidebarOpen(true)}
                aria-label="Open admin menu"
              >
                <Menu size={18} />
              </button>
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.2em] text-teal-700">
                  Admin Console
                </p>
                <h1 className="font-display text-lg font-semibold text-slate-950 sm:text-xl">
                  Platform Operations
                </h1>
              </div>
            </div>
            <div className="hidden items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-600 sm:flex">
              <Building2 size={16} className="text-teal-700" />
              All issuer organizations
            </div>
          </div>
        </header>

        <main className="px-4 py-6 sm:px-6">{children}</main>
      </div>
    </div>
  )
}
