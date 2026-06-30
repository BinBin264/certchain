"use client"

import { FormEvent, useMemo, useState } from "react"
import { useRouter } from "next/navigation"

import { useMutationRegister } from "@/hooks/mutation/useMutationRegister"
import { Button } from "@/components/ui/button"
import { AuthCheckboxField } from "@/components/auth/auth-checkbox-field"
import { AuthFormField } from "@/components/auth/auth-form-field"
import { extractErrorMessage, notifyError, notifySuccess } from "@/lib/notify"

interface RegisterFormValues {
  fullName: string
  organizationName: string
  email: string
  password: string
  confirmPassword: string
  acceptedTerms: boolean
}

function validate(values: RegisterFormValues) {
  const errors: Partial<Record<keyof RegisterFormValues, string>> = {}

  if (!values.fullName.trim()) {
    errors.fullName = "Full name is required."
  }

  if (!values.organizationName.trim()) {
    errors.organizationName = "Organization name is required."
  }

  if (!values.email.trim()) {
    errors.email = "Email is required."
  } else if (!/\S+@\S+\.\S+/.test(values.email)) {
    errors.email = "Please enter a valid email address."
  }

  if (!values.password) {
    errors.password = "Password is required."
  } else if (values.password.length < 8) {
    errors.password = "Password must be at least 8 characters."
  }

  if (!values.confirmPassword) {
    errors.confirmPassword = "Please confirm your password."
  } else if (values.confirmPassword !== values.password) {
    errors.confirmPassword = "Password confirmation does not match."
  }

  if (!values.acceptedTerms) {
    errors.acceptedTerms = "You must accept Terms and Privacy Policy."
  }

  return errors
}

/**
 * Register form component.
 */
export function RegisterForm() {
  const router = useRouter()
  const [values, setValues] = useState<RegisterFormValues>({
    fullName: "",
    organizationName: "",
    email: "",
    password: "",
    confirmPassword: "",
    acceptedTerms: false,
  })
  const [submitMessage, setSubmitMessage] = useState("")

  const mutation = useMutationRegister()
  const errors = useMemo(() => validate(values), [values])

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSubmitMessage("")

    if (Object.keys(errors).length > 0) {
      const msg = "Please fix form errors before creating account."
      setSubmitMessage(msg)
      notifyError(new Error(msg))
      return
    }

    try {
      await mutation.mutateAsync({
        fullName: values.fullName,
        organizationName: values.organizationName,
        email: values.email,
        password: values.password,
      })
      const msg = "Account created. Please check your email and verify before signing in."
      setSubmitMessage(msg)
      notifySuccess("Registration successful", msg)
    } catch (error) {
      const msg = extractErrorMessage(error, "Account creation failed. Please try again.")
      setSubmitMessage(msg)
      notifyError(new Error(msg))
    }
  }

  return (
    <form className="space-y-4" onSubmit={handleSubmit} noValidate>
      <AuthFormField
        id="fullName"
        label="Manager full name"
        placeholder="Nguyen Van A"
        autoComplete="name"
        value={values.fullName}
        error={errors.fullName}
        onChange={(value) => setValues((prev) => ({ ...prev, fullName: value }))}
      />

      <AuthFormField
        id="organizationName"
        label="Organization name"
        placeholder="ABC University"
        autoComplete="organization"
        value={values.organizationName}
        error={errors.organizationName}
        onChange={(value) => setValues((prev) => ({ ...prev, organizationName: value }))}
      />

      <AuthFormField
        id="registerEmail"
        label="Manager email"
        type="email"
        placeholder="you@organization.com"
        autoComplete="email"
        value={values.email}
        error={errors.email}
        onChange={(value) => setValues((prev) => ({ ...prev, email: value }))}
      />

      <AuthFormField
        id="registerPassword"
        label="Password"
        type="password"
        placeholder="Create a secure password"
        autoComplete="new-password"
        value={values.password}
        error={errors.password}
        onChange={(value) => setValues((prev) => ({ ...prev, password: value }))}
      />

      <AuthFormField
        id="confirmPassword"
        label="Confirm password"
        type="password"
        placeholder="Re-enter your password"
        autoComplete="new-password"
        value={values.confirmPassword}
        error={errors.confirmPassword}
        onChange={(value) => setValues((prev) => ({ ...prev, confirmPassword: value }))}
      />

      <AuthCheckboxField
        id="acceptedTerms"
        checked={values.acceptedTerms}
        error={errors.acceptedTerms}
        onChange={(checked) => setValues((prev) => ({ ...prev, acceptedTerms: checked }))}
        label={
          <>
            I agree to the <span className="font-medium text-[#1A4A96]">Terms</span> and{" "}
            <span className="font-medium text-[#1A4A96]">Privacy Policy</span>.
          </>
        }
      />

      <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 px-3 py-2 text-xs leading-5 text-emerald-900">
        Become the issuer creates a new organization and makes this account the issuer manager.
        Managers can later create staff accounts inside Staff Management.
      </div>

      {submitMessage ? (
        <p
          className={`rounded-lg border px-3 py-2 text-sm ${
            submitMessage.toLowerCase().includes("success")
              ? "border-emerald-200 bg-emerald-50 text-emerald-700"
              : "border-red-200 bg-red-50 text-red-700"
          }`}
          role="alert"
        >
          {submitMessage}
        </p>
      ) : null}

      <Button
        type="submit"
        className="h-11 w-full rounded-xl bg-[#133A7C] text-white hover:bg-[#0F316A] focus-visible:ring-2 focus-visible:ring-[#133A7C]/40"
        disabled={mutation.isPending}
      >
        {mutation.isPending ? "Creating issuer..." : "Create issuer organization"}
      </Button>

      <p className="text-center text-sm text-slate-500">
        Already have an account?{" "}
        <button
          type="button"
          onClick={() => router.push("/login")}
          className="font-semibold text-[#1A4A96] hover:text-[#153E7F]"
        >
          Sign in
        </button>
      </p>
    </form>
  )
}
