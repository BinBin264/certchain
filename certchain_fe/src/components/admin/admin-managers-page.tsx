"use client"

import { useEffect, useState } from "react"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { Loader2, Search, ShieldOff, ShieldCheck } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { getAdminManagers, updateAdminManagerStatus, type AdminManager } from "@/lib/api/admin"
import { notifyError, notifySuccess } from "@/lib/notify"
import type { UserStatus } from "@/types/auth"
import { formatDateTime } from "./admin-format"

export function AdminManagersPage() {
  const queryClient = useQueryClient()
  const [search, setSearch] = useState("")
  const [updatingId, setUpdatingId] = useState<string | null>(null)
  const managersQuery = useQuery({
    queryKey: ["admin-managers"],
    queryFn: getAdminManagers,
  })

  useEffect(() => {
    if (managersQuery.isError) {
      notifyError(managersQuery.error, "Failed to load manager accounts.")
    }
  }, [managersQuery.error, managersQuery.isError])

  const managers = managersQuery.data ?? []
  const filteredManagers = managers.filter((manager) => {
    const query = search.trim().toLowerCase()
    if (!query) return true
    return [
      manager.fullName,
      manager.email,
      manager.organization?.name,
      manager.organization?.code,
    ]
      .filter(Boolean)
      .some((value) => value!.toLowerCase().includes(query))
  })

  async function changeStatus(manager: AdminManager, status: UserStatus) {
    setUpdatingId(manager.id)
    try {
      await updateAdminManagerStatus(manager.id, status)
      notifySuccess(status === "ACTIVE" ? "Manager enabled" : "Manager disabled")
      await queryClient.invalidateQueries({ queryKey: ["admin-managers"] })
      await queryClient.invalidateQueries({ queryKey: ["admin-summary"] })
    } catch (error) {
      notifyError(error, "Update manager status failed.")
    } finally {
      setUpdatingId(null)
    }
  }

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-slate-200 bg-white px-5 py-6 shadow-sm">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-teal-700">
          Account Governance
        </p>
        <div className="mt-2 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <h2 className="font-display text-3xl font-semibold text-slate-950">
              Manager accounts
            </h2>
            <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600">
              Review issuer managers, organization ownership, and disable accounts when access should be suspended.
            </p>
          </div>
          <div className="relative w-full max-w-md">
            <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={17} />
            <Input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search manager or organization"
              className="h-11 pl-10"
            />
          </div>
        </div>
      </section>

      <Card className="border-slate-200 bg-white shadow-sm">
        <CardHeader>
          <CardTitle className="text-slate-950">Issuer managers</CardTitle>
          <CardDescription>
            Manager accounts are created when a user registers a new issuer organization.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {managersQuery.isLoading ? (
            <div className="flex h-40 items-center justify-center text-slate-500">
              <Loader2 className="mr-2 animate-spin" size={18} />
              Loading managers...
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[960px] text-left text-sm">
                <thead className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-2 py-3">Manager</th>
                    <th className="px-2 py-3">Organization</th>
                    <th className="px-2 py-3">Usage</th>
                    <th className="px-2 py-3">Status</th>
                    <th className="px-2 py-3">Last login</th>
                    <th className="px-2 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredManagers.map((manager) => (
                    <tr key={manager.id} className="border-b border-slate-100 align-top">
                      <td className="px-2 py-3">
                        <p className="font-semibold text-slate-900">{manager.fullName}</p>
                        <p className="mt-1 text-xs text-slate-500">{manager.email}</p>
                      </td>
                      <td className="px-2 py-3">
                        <p className="font-semibold text-slate-800">{manager.organization?.name ?? "-"}</p>
                        <p className="mt-1 font-mono text-xs text-slate-500">{manager.organization?.code ?? "-"}</p>
                      </td>
                      <td className="px-2 py-3 text-slate-600">
                        <div className="grid gap-1 text-xs">
                          <span>{manager.organization?.usersCount ?? 0} users</span>
                          <span>{manager.organization?.certificatesCount ?? 0} certificates</span>
                          <span>{manager.organization?.certificateSlotLimit ?? 0} slot limit</span>
                        </div>
                      </td>
                      <td className="px-2 py-3">
                        <StatusBadge status={manager.status} />
                      </td>
                      <td className="px-2 py-3 text-slate-600">{formatDateTime(manager.lastLoginAt)}</td>
                      <td className="px-2 py-3">
                        <div className="flex justify-end gap-2">
                          {manager.status === "ACTIVE" ? (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              className="gap-2 border-red-200 text-red-700 hover:bg-red-50"
                              disabled={updatingId === manager.id}
                              onClick={() => void changeStatus(manager, "DISABLED")}
                            >
                              {updatingId === manager.id ? <Loader2 className="animate-spin" size={15} /> : <ShieldOff size={15} />}
                              Disable
                            </Button>
                          ) : (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              className="gap-2 border-emerald-200 text-emerald-700 hover:bg-emerald-50"
                              disabled={updatingId === manager.id}
                              onClick={() => void changeStatus(manager, "ACTIVE")}
                            >
                              {updatingId === manager.id ? <Loader2 className="animate-spin" size={15} /> : <ShieldCheck size={15} />}
                              Enable
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                  {filteredManagers.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-2 py-10 text-center text-sm text-slate-500">
                        No manager accounts found.
                      </td>
                    </tr>
                  ) : null}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}

function StatusBadge({ status }: { status: UserStatus }) {
  if (status === "ACTIVE") return <Badge tone="success">Active</Badge>
  if (status === "DISABLED") return <Badge tone="danger">Disabled</Badge>
  return <Badge tone="warning">Pending</Badge>
}
