"use client"

import Image from "next/image"
import { useRouter } from "next/navigation"

import { Button } from "@/components/ui/button"

const navItems = [
  { href: "/", label: "Verify" },
]

export function SiteHeader() {
  const router = useRouter()
  return (
    <header className="sticky top-0 z-40 border-b border-border/70 bg-background/75 backdrop-blur-xl">
      <div className="mx-auto flex h-16 w-full max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <button type="button" onClick={() => router.push("/")} className="flex items-center gap-2">
          <Image
            src="/logo-certchain.svg"
            alt="CertChain"
            width={164}
            height={40}
            priority
          />
        </button>

        <nav className="hidden items-center gap-6 md:flex">
          {navItems.map((item) => (
            <button
              type="button"
              key={item.href}
              onClick={() => router.push(item.href)}
              className="text-sm font-medium text-slate-700 transition-colors hover:text-emerald-700"
            >
              {item.label}
            </button>
          ))}
        </nav>

        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="text-slate-700 hover:bg-emerald-50 hover:text-emerald-700"
            onClick={() => router.push("/login")}
          >
            Sign in
          </Button>
          <Button
            type="button"
            size="sm"
            className="hidden bg-emerald-600 text-white hover:bg-emerald-700 sm:inline-flex"
            onClick={() => router.push("/register")}
          >
            Become the issuer
          </Button>
        </div>
      </div>
    </header>
  )
}
