"use client"

import { FormEvent, useMemo, useState } from "react"
import { useRouter } from "next/navigation"

import { useMutationLogin } from "@/hooks/mutation/useMutationLogin"
import { Button } from "@/components/ui/button"
import { AuthCheckboxField } from "@/components/auth/auth-checkbox-field"
import { AuthFormField } from "@/components/auth/auth-form-field"
import { extractErrorMessage, notifyError, notifySuccess } from "@/lib/notify"

interface LoginFormValues {
  email: string
  password: string
  rememberMe: boolean
}

function validate(values: LoginFormValues) {
  const errors: Partial<Record<keyof LoginFormValues, string>> = {}

  if (!values.email.trim()) {
    errors.email = "Email is required."
  } else if (!/\S+@\S+\.\S+/.test(values.email)) {
    errors.email = "Please enter a valid email address."
  }

  if (!values.password.trim()) {
    errors.password = "Password is required."
  }

  return errors
}

/**
 * Login form component.
 */
export function LoginForm() {
  const router = useRouter()
  const [values, setValues] = useState<LoginFormValues>({
    email: "",
    password: "",
    rememberMe: false,
  })
  const [submitError, setSubmitError] = useState<string>("")

  const mutation = useMutationLogin()
  const errors = useMemo(() => validate(values), [values])

  function getRedirectPath() {
    if (typeof window === "undefined") {
      return "/dashboard"
    }

    const query = new URLSearchParams(window.location.search)
    const candidate = query.get("next")

    if (!candidate || !candidate.startsWith("/dashboard")) {
      return "/dashboard"
    }

    return candidate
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

    try {
      const session = await mutation.mutateAsync({
        email: values.email,
        password: values.password,
      })
      const msg = "Signed in successfully."
      setSubmitError(msg)
      notifySuccess(msg)
      router.push(session.user.role === "ADMIN" ? "/admin" : getRedirectPath())
    } catch (error) {
      const msg = extractErrorMessage(error, "Sign in failed. Please check your credentials.")
      setSubmitError(msg)
      notifyError(new Error(msg))
    }
  }

  return (
    <form className="space-y-4" onSubmit={handleSubmit} noValidate>
      <AuthFormField
        id="email"
        type="email"
        label="Email"
        placeholder="you@organization.com"
        autoComplete="email"
        value={values.email}
        error={errors.email}
        onChange={(value) => setValues((prev) => ({ ...prev, email: value }))}
      />

      <AuthFormField
        id="password"
        type="password"
        label="Password"
        placeholder="Enter your password"
        autoComplete="current-password"
        value={values.password}
        error={errors.password}
        onChange={(value) => setValues((prev) => ({ ...prev, password: value }))}
      />

      <div className="flex items-center justify-between gap-4">
        <AuthCheckboxField
          id="rememberMe"
          label="Remember me"
          checked={values.rememberMe}
          onChange={(checked) => setValues((prev) => ({ ...prev, rememberMe: checked }))}
        />
        <button
          type="button"
          className="text-sm font-medium text-[#1A4A96] transition-colors hover:text-[#153E7F]"
        >
          Forgot password?
        </button>
      </div>

      {submitError ? (
        <p
          className={`rounded-lg border px-3 py-2 text-sm ${
            submitError.toLowerCase().includes("success")
              ? "border-emerald-200 bg-emerald-50 text-emerald-700"
              : "border-red-200 bg-red-50 text-red-700"
          }`}
          role="alert"
        >
          {submitError}
        </p>
      ) : null}

      <Button
        type="submit"
        className="h-11 w-full rounded-xl bg-[#133A7C] text-white hover:bg-[#0F316A] focus-visible:ring-2 focus-visible:ring-[#133A7C]/40"
        disabled={mutation.isPending}
      >
        {mutation.isPending ? "Signing in..." : "Sign in"}
      </Button>

      <p className="text-center text-sm text-slate-500">
        New to CertChain?{" "}
        <button
          type="button"
          onClick={() => router.push("/register")}
          className="font-semibold text-[#1A4A96] hover:text-[#153E7F]"
        >
          Create account
        </button>
      </p>
    </form>
  )
}
