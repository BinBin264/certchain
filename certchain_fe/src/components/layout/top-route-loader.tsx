"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import { usePathname, useSearchParams } from "next/navigation"

import { getAuthSession } from "@/lib/auth/session"

function isModifiedClick(event: MouseEvent) {
  return event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0
}

function isSameRoute(nextUrl: URL) {
  return (
    nextUrl.origin === window.location.origin &&
    nextUrl.pathname === window.location.pathname &&
    nextUrl.search === window.location.search
  )
}

function shouldStartForAnchor(anchor: HTMLAnchorElement) {
  if (anchor.target && anchor.target !== "_self") return false
  if (anchor.hasAttribute("download")) return false
  if (!anchor.href) return false

  const nextUrl = new URL(anchor.href, window.location.href)
  if (nextUrl.origin !== window.location.origin) return false
  if (isSameRoute(nextUrl)) return false

  return true
}

export function TopRouteLoader() {
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const routeKey = `${pathname}?${searchParams.toString()}`

  const [visible, setVisible] = useState(false)
  const [progress, setProgress] = useState(0)
  const intervalRef = useRef<number | null>(null)
  const hideTimerRef = useRef<number | null>(null)

  const color = useMemo(() => {
    if (pathname?.startsWith("/admin")) return "#0f766e"
    if (!pathname?.startsWith("/dashboard")) return "#059669"

    const role = getAuthSession()?.user.role
    if (role === "ADMIN") return "#0f766e"
    return role === "ISSUER_MANAGER" ? "#b91c1c" : "#133A7C"
  }, [pathname])

  const clearTimers = () => {
    if (intervalRef.current) {
      window.clearInterval(intervalRef.current)
      intervalRef.current = null
    }
    if (hideTimerRef.current) {
      window.clearTimeout(hideTimerRef.current)
      hideTimerRef.current = null
    }
  }

  const start = () => {
    clearTimers()
    setVisible(true)
    setProgress(8)

    intervalRef.current = window.setInterval(() => {
      setProgress((current) => {
        if (current >= 92) return current
        return current + Math.max(1, Math.round((92 - current) * 0.18))
      })
    }, 220)
  }

  const done = () => {
    if (!visible) return

    if (intervalRef.current) {
      window.clearInterval(intervalRef.current)
      intervalRef.current = null
    }

    setProgress(100)
    hideTimerRef.current = window.setTimeout(() => {
      setVisible(false)
      setProgress(0)
    }, 260)
  }

  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      if (event.defaultPrevented || isModifiedClick(event)) return

      const target = event.target as Element | null
      const anchor = target?.closest("a[href]") as HTMLAnchorElement | null
      if (!anchor || !shouldStartForAnchor(anchor)) return

      start()
    }

    const onManualStart = () => start()

    const originalPushState = window.history.pushState
    const originalReplaceState = window.history.replaceState

    window.history.pushState = function pushStateWithLoader(...args) {
      const next = args[2]
      if (typeof next === "string" || next instanceof URL) {
        const nextUrl = new URL(next, window.location.href)
        if (!isSameRoute(nextUrl)) start()
      }
      return originalPushState.apply(this, args)
    }

    window.history.replaceState = function replaceStateWithLoader(...args) {
      const next = args[2]
      if (typeof next === "string" || next instanceof URL) {
        const nextUrl = new URL(next, window.location.href)
        if (!isSameRoute(nextUrl)) start()
      }
      return originalReplaceState.apply(this, args)
    }

    window.addEventListener("popstate", start)
    window.addEventListener("certchain:route-progress-start", onManualStart)
    document.addEventListener("click", onClick, true)

    return () => {
      window.history.pushState = originalPushState
      window.history.replaceState = originalReplaceState
      window.removeEventListener("popstate", start)
      window.removeEventListener("certchain:route-progress-start", onManualStart)
      document.removeEventListener("click", onClick, true)
      clearTimers()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    done()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [routeKey])

  return (
    <div
      aria-hidden
      className="pointer-events-none fixed left-0 right-0 top-0 z-[9999] h-1 overflow-hidden bg-transparent"
    >
      <div
        className="h-full origin-left transition-transform duration-200 ease-out"
        style={{
          transform: `scaleX(${visible ? progress / 100 : 0})`,
          backgroundColor: color,
          boxShadow: visible ? `0 0 16px ${color}` : "none",
        }}
      />
    </div>
  )
}
