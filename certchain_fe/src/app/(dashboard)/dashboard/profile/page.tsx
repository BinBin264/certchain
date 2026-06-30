"use client"

import { useEffect, useState } from "react"

import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { getAuthSession } from "@/lib/auth/session"
import type { LoginResponse } from "@/types/auth"

export default function DashboardProfilePage() {
  const [session, setSession] = useState<LoginResponse | null>(null)

  useEffect(() => {
    setSession(getAuthSession())
  }, [])

  const user = session?.user
  const roleLabel = user?.role === "ISSUER_MANAGER" ? "Issuer Manager" : "Issuer Staff"

  return (
    <div className="max-w-3xl space-y-5">
      <Card className="border-slate-200 bg-white shadow-sm">
        <CardHeader>
          <CardTitle className="text-[#0F2D65]">Profile</CardTitle>
          <CardDescription>Current issuer workspace account.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center gap-4">
            <div className="flex h-14 w-14 items-center justify-center rounded-full bg-[#123B84] text-lg font-semibold text-white">
              {getInitials(user?.fullName)}
            </div>
            <div>
              <p className="text-lg font-semibold text-slate-900">{user?.fullName ?? "Unknown user"}</p>
              <p className="text-sm text-slate-500">{user?.email ?? "-"}</p>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <ProfileRow label="Role" value={roleLabel} />
            <ProfileRow label="Organization ID" value={user?.organizationId ?? "-"} mono />
            <ProfileRow label="User ID" value={user?.id ?? "-"} mono />
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Session</p>
              <Badge tone={session?.accessToken ? "success" : "danger"} className="mt-1">
                {session?.accessToken ? "Active" : "Missing"}
              </Badge>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}

function ProfileRow({ label, value, mono = false }: { label: string; value: string; mono?: boolean }) {
  return (
    <div>
      <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">{label}</p>
      <p className={mono ? "mt-1 break-all font-mono text-xs text-slate-700" : "mt-1 text-sm text-slate-700"}>
        {value}
      </p>
    </div>
  )
}

function getInitials(name?: string) {
  if (!name) return "CN"
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("") || "CN"
}
