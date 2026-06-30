"use client"

import type { ReactNode } from "react"
import { useEffect, useMemo, useState } from "react"
import { usePathname, useRouter } from "next/navigation"

import { DashboardLayout } from "@/components/dashboard"
import { clearAuthSession, getAuthSession } from "@/lib/auth/session"
import type { DashboardNavItem, DashboardRole } from "@/types/dashboard"
import type { LoginResponse } from "@/types/auth"

const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_BASE_URL?.replace(/\/$/, "") ??
  "http://localhost:4000"

const sidebarItems: DashboardNavItem[] = [
  { label: "Dashboard", href: "/dashboard", roles: ["STAFF", "MANAGER"] },
  { label: "Certificates", href: "/dashboard/certificates", roles: ["STAFF", "MANAGER"] },
  { label: "Create Certificate", href: "/dashboard/certificates/new", roles: ["STAFF"] },
  { label: "Billing / Slots", href: "/dashboard/billing", roles: ["MANAGER"] },
  { label: "Staff Management", href: "/dashboard/users", roles: ["MANAGER"] },
]

export default function IssuerDashboardRouteLayout({
  children,
}: {
  children: ReactNode
}) {
  const router = useRouter()
  const pathname = usePathname()
  const [session, setSession] = useState<LoginResponse | null>(null)
  const [checked, setChecked] = useState(false)

  useEffect(() => {
    let cancelled = false

    async function checkSession() {
      const query = typeof window !== "undefined" ? window.location.search.replace(/^\?/, "") : ""
      const next = encodeURIComponent(`${pathname}${query ? `?${query}` : ""}`)

      function redirectToLogin() {
        clearAuthSession()
        router.replace(`/login?next=${next}`)
      }

      const current = getAuthSession()
      if (!current?.accessToken) {
        redirectToLogin()
        if (!cancelled) setChecked(true)
        return
      }

      if (current.user.role === "ADMIN") {
        router.replace("/admin")
        if (!cancelled) setChecked(true)
        return
      }

      try {
        const response = await fetch(`${API_BASE_URL}/auth/profile`, {
          headers: {
            Authorization: `Bearer ${current.accessToken}`,
          },
          cache: "no-store",
        })

        if (!response.ok) {
          redirectToLogin()
          if (!cancelled) setChecked(true)
          return
        }

        if (!cancelled) {
          setSession(current)
          setChecked(true)
        }
      } catch {
        redirectToLogin()
        if (!cancelled) setChecked(true)
      }
    }

    void checkSession()

    return () => {
      cancelled = true
    }
  }, [pathname, router])

  const role: DashboardRole = session?.user.role === "ISSUER_STAFF" ? "STAFF" : "MANAGER"
  const visibleItems = useMemo(
    () => sidebarItems.filter((item) => item.roles.includes(role)),
    [role]
  )

  if (!checked || !session || session.user.role === "ADMIN") {
    return <div className="min-h-screen bg-[#F4F7FB]" />
  }

  return (
    <DashboardLayout
      title="Dashboard"
      organizationName={session.user.fullName}
      role={role}
      sidebarItems={visibleItems}
    >
      {children}
    </DashboardLayout>
  )
}
