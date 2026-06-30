"use client"

import { FormEvent, useMemo, useState } from "react"
import { useRouter } from "next/navigation"
import { ShieldCheck } from "lucide-react"

import { Button } from "@/components/ui/button"
import { AuthFormField } from "@/components/auth/auth-form-field"
import { adminLogin } from "@/lib/api/auth"
import { extractErrorMessage, notifyError, notifySuccess } from "@/lib/notify"

interface AdminLoginValues {
  email: string
  password: string
}

function validate(values: AdminLoginValues) {
  const errors: Partial<Record<keyof AdminLoginValues, string>> = {}

  if (!values.email.trim()) {
    errors.email = "Admin email is required."
  } else if (!/\S+@\S+\.\S+/.test(values.email)) {
    errors.email = "Please enter a valid email address."
  }

  if (!values.password.trim()) {
    errors.password = "Password is required."
  }

  return errors
}

export function AdminLoginForm() {
  const router = useRouter()
  const [values, setValues] = useState<AdminLoginValues>({
    email: "",
    password: "",
  })
  const [submitError, setSubmitError] = useState("")
  const [isSubmitting, setIsSubmitting] = useState(false)
  const errors = useMemo(() => validate(values), [values])

  function getRedirectPath() {
    if (typeof window === "undefined") return "/admin"

    const query = new URLSearchParams(window.location.search)
    const next = query.get("next")
    return next?.startsWith("/admin") ? next : "/admin"
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSubmitError("")

    if (Object.keys(errors).length > 0) {
      const msg = "Please fix form errors before continuing."
      setSubmitError(msg)
      notifyError(new Error(msg))
      return
    }

    setIsSubmitting(true)
    try {
      await adminLogin({
        email: values.email,
        password: values.password,
      })
      notifySuccess("Admin signed in successfully.")
      router.push(getRedirectPath())
    } catch (error) {
      const msg = extractErrorMessage(error, "Admin sign in failed.")
      setSubmitError(msg)
      notifyError(new Error(msg))
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <main className="min-h-screen bg-[#F5F7FA] px-4 py-6 sm:px-6 lg:px-10">
      <div className="mx-auto grid min-h-[calc(100vh-3rem)] w-full max-w-6xl gap-6 lg:grid-cols-[0.95fr_1.05fr]">
        <section className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-slate-950 p-7 text-white shadow-sm">
          <div>
            <button
              type="button"
              onClick={() => router.push("/")}
              className="inline-flex items-center gap-2 text-sm font-semibold text-teal-200"
            >
              <ShieldCheck size={18} />
              CertChain Admin
            </button>
            <h1 className="mt-12 max-w-lg font-display text-4xl font-semibold leading-tight">
              Platform control for issuer accounts and payment operations.
            </h1>
            <p className="mt-4 max-w-md text-sm leading-6 text-slate-300">
              Admin accounts review issuer managers, monitor organizations, and inspect SePay slot payment activity.
            </p>
          </div>

          <div className="mt-12 grid gap-3 text-sm text-slate-200 sm:grid-cols-3 lg:grid-cols-1">
            <div className="rounded-xl border border-white/10 bg-white/5 p-3">
              Manager accounts
            </div>
            <div className="rounded-xl border border-white/10 bg-white/5 p-3">
              Organization slots
            </div>
            <div className="rounded-xl border border-white/10 bg-white/5 p-3">
              SePay IPN logs
            </div>
          </div>
        </section>

        <section className="flex items-center justify-center rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <form className="w-full max-w-md space-y-4" onSubmit={handleSubmit} noValidate>
            <header className="space-y-2">
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-teal-700">
                Platform Admin
              </p>
              <h2 className="font-display text-3xl font-semibold text-slate-950">
                Admin login
              </h2>
              <p className="text-sm leading-6 text-slate-500">
                Use a platform admin account. Issuer manager and staff accounts are rejected here.
              </p>
            </header>

            <AuthFormField
              id="adminEmail"
              type="email"
              label="Admin email"
              placeholder="admin@certchain.local"
              autoComplete="email"
              value={values.email}
              error={errors.email}
              onChange={(value) => setValues((prev) => ({ ...prev, email: value }))}
            />

            <AuthFormField
              id="adminPassword"
              type="password"
              label="Password"
              placeholder="Enter admin password"
              autoComplete="current-password"
              value={values.password}
              error={errors.password}
              onChange={(value) => setValues((prev) => ({ ...prev, password: value }))}
            />

            {submitError ? (
              <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">
                {submitError}
              </p>
            ) : null}

            <Button
              type="submit"
              className="h-11 w-full rounded-xl bg-slate-950 text-white hover:bg-slate-800"
              disabled={isSubmitting}
            >
              {isSubmitting ? "Signing in..." : "Sign in to admin"}
            </Button>

            <p className="text-center text-sm text-slate-500">
              Issuer account?{" "}
              <button
                type="button"
                onClick={() => router.push("/login")}
                className="font-semibold text-teal-700 hover:text-teal-800"
              >
                Go to issuer login
              </button>
            </p>
          </form>
        </section>
      </div>
    </main>
  )
}
