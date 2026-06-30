"use client"

import type { ReactNode } from "react"
import { useRouter } from "next/navigation"
import { ArrowLeft, ShieldCheck } from "lucide-react"

interface AuthShellProps {
  title: string
  subtitle: string
  children: ReactNode
}

const trustBullets = [
  "Tamper-evident certificate records",
  "On-chain verification readiness",
  "Institution-grade issuer workflow",
]

/**
 * Layout chung cho trang login/register.
 *
 * - Desktop: split 2 cột (brand panel + auth card)
 * - Mobile: stack theo chiều dọc
 */
export function AuthShell({ title, subtitle, children }: AuthShellProps) {
  const router = useRouter()
  return (
    <main className="min-h-screen bg-[#F3F6FB] px-4 py-6 sm:px-6 lg:px-10">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 lg:grid lg:grid-cols-[1.08fr_0.92fr] lg:gap-0">
        <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#0B1F4A] via-[#112A5A] to-[#1C3B73] p-6 text-white shadow-[0_24px_80px_-32px_rgba(15,37,84,0.75)] sm:p-8 lg:rounded-r-none lg:p-10">
          <div className="pointer-events-none absolute -right-16 -top-16 h-52 w-52 rounded-full bg-emerald-400/20 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-20 -left-20 h-56 w-56 rounded-full bg-blue-400/20 blur-3xl" />

          <button
            type="button"
            onClick={() => router.push("/")}
            className="relative inline-flex items-center gap-2 text-sm font-semibold text-white/90"
          >
            <ShieldCheck size={18} className="text-emerald-300" />
            CertChain
          </button>

          <h1 className="relative mt-10 max-w-md font-display text-3xl font-semibold leading-tight sm:text-4xl">
            Trust every digital certificate before you act.
          </h1>
          <p className="relative mt-4 max-w-md text-sm leading-6 text-blue-100/90 sm:text-base">
            Secure, verifiable, and institution-ready authentication for certificate issuers,
            employers, and compliance teams.
          </p>

          <ul className="relative mt-8 space-y-3">
            {trustBullets.map((bullet) => (
              <li key={bullet} className="flex items-start gap-2 text-sm text-blue-50/95">
                <span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-emerald-300" />
                {bullet}
              </li>
            ))}
          </ul>
        </section>

        <section className="flex items-center justify-center rounded-3xl border border-slate-200 bg-white/95 p-4 shadow-[0_24px_70px_-38px_rgba(15,23,42,0.4)] sm:p-6 lg:rounded-l-none lg:border-l-0 lg:p-8">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-[0_16px_45px_-34px_rgba(15,23,42,0.6)] sm:p-8">
            <button
              type="button"
              onClick={() => router.push("/")}
              className="mb-5 inline-flex items-center gap-1 text-sm font-semibold text-[#1A4A96] hover:text-[#0F2D65]"
            >
              <ArrowLeft size={16} />
              Back to verification
            </button>
            <header className="mb-6 space-y-1.5">
              <h2 className="font-display text-2xl font-semibold tracking-tight text-[#0F2D65]">
                {title}
              </h2>
              <p className="text-sm leading-6 text-slate-500">{subtitle}</p>
            </header>
            {children}
          </div>
        </section>
      </div>
    </main>
  )
}
