"use client"

import type { ReactNode } from "react"
import { useEffect, useState } from "react"
import { usePathname, useRouter } from "next/navigation"

import { getAuthSession } from "@/lib/auth/session"

interface RequireAuthProps {
  children: ReactNode
}

export function RequireAuth({ children }: RequireAuthProps) {
  const router = useRouter()
  const pathname = usePathname()
  const [authorized, setAuthorized] = useState(false)
  const [checked, setChecked] = useState(false)

  useEffect(() => {
    const session = getAuthSession()
    const hasToken = Boolean(session?.accessToken)

    if (!hasToken) {
      const query = typeof window !== "undefined" ? window.location.search : ""
      const next = encodeURIComponent(`${pathname}${query}`)
      router.replace(`/login?next=${next}`)
      setAuthorized(false)
      setChecked(true)
      return
    }

    setAuthorized(true)
    setChecked(true)
  }, [pathname, router])

  if (!checked || !authorized) {
    return <div className="min-h-screen bg-[#F4F7FB]" />
  }

  return <>{children}</>
}
