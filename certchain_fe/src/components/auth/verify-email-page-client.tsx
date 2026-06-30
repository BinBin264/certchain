"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import { useRouter } from "next/navigation"

import { verifyOrganizationEmail } from "@/lib/api/auth"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { notifyError, notifySuccess } from "@/lib/notify"

type VerifyState = "loading" | "success" | "error"

export function VerifyEmailPageClient({ token }: { token: string }) {
  const router = useRouter()
  const [state, setState] = useState<VerifyState>("loading")
  const [message, setMessage] = useState("Verifying your organization email...")
  const requestedRef = useRef(false)

  useEffect(() => {
    if (requestedRef.current) return
    requestedRef.current = true

    if (!token) {
      setState("error")
      setMessage("Verification token is missing.")
      notifyError(new Error("Verification token is missing."))
      return
    }

    let cancelled = false

    void (async () => {
      try {
        const response = await verifyOrganizationEmail(token)
        if (cancelled) return
        setState("success")
        setMessage(response.message)
        notifySuccess("Email verified", response.message)
      } catch (error) {
        if (cancelled) return
        setState("error")
        const msg =
          error instanceof Error ? error.message : "Verification failed. Please request a new link."
        setMessage(msg)
        notifyError(new Error(msg))
      }
    })()

    return () => {
      cancelled = true
    }
  }, [token])

  const toneClass = useMemo(() => {
    if (state === "success") return "border-emerald-200 bg-emerald-50 text-emerald-700"
    if (state === "error") return "border-red-200 bg-red-50 text-red-700"
    return "border-slate-200 bg-slate-50 text-slate-600"
  }, [state])

  return (
    <section className="px-4 py-14 sm:px-6 lg:px-8">
      <div className="mx-auto w-full max-w-xl">
        <Card className="border-slate-200 bg-white shadow-sm">
          <CardHeader>
            <CardTitle>Organization Email Verification</CardTitle>
            <CardDescription>
              Confirm your organization email before signing in to issuer dashboard.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className={`rounded-xl border px-4 py-3 text-sm ${toneClass}`}>{message}</p>

            <div className="flex flex-wrap gap-2">
              <Button type="button" onClick={() => router.push("/login")}>
                Go to Sign in
              </Button>
              <Button type="button" variant="outline" onClick={() => router.push("/register")}>
                Back to Register
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    </section>
  )
}
