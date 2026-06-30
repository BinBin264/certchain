"use client"

import { FormEvent, useState } from "react"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { KeyRound, Loader2, ShieldCheck, UserPlus } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import {
  createIssuerUser,
  getIssuerUsers,
  resetIssuerStaffPassword,
  updateIssuerUserStatus,
  type IssuerUserStatus,
} from "@/lib/api/users"
import { getAuthSession } from "@/lib/auth/session"
import { notifyError, notifySuccess } from "@/lib/notify"

export function UserManagementPage() {
  const queryClient = useQueryClient()
  const usersQuery = useQuery({
    queryKey: ["issuer-users"],
    queryFn: getIssuerUsers,
  })

  const [form, setForm] = useState({
    fullName: "",
    email: "",
  })
  const [isCreating, setIsCreating] = useState(false)
  const [resettingId, setResettingId] = useState<string | null>(null)
  const session = getAuthSession()

  async function refresh() {
    await queryClient.invalidateQueries({ queryKey: ["issuer-users"] })
  }

  async function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setIsCreating(true)
    try {
      await createIssuerUser(form)
      setForm({ fullName: "", email: "" })
      notifySuccess("Staff account created", "Default password is 123456.")
      await refresh()
    } catch (error) {
      notifyError(error, "Create user failed.")
    } finally {
      setIsCreating(false)
    }
  }

  async function handleStatus(id: string, status: IssuerUserStatus) {
    try {
      await updateIssuerUserStatus(id, status)
      notifySuccess("Status updated")
      await refresh()
    } catch (error) {
      notifyError(error, "Update status failed.")
    }
  }

  async function handleResetPassword(id: string, email: string) {
    const confirmed = window.confirm(`Reset password for ${email} to 123456?`)
    if (!confirmed) return

    setResettingId(id)
    try {
      const result = await resetIssuerStaffPassword(id)
      notifySuccess("Password reset", `Temporary password: ${result.temporaryPassword}`)
      await refresh()
    } catch (error) {
      notifyError(error, "Reset password failed.")
    } finally {
      setResettingId(null)
    }
  }

  const users = usersQuery.data ?? []
  const staffUsers = users.filter((user) => user.role === "ISSUER_STAFF")
  const manager = users.find((user) => user.id === session?.user.id) ??
    users.find((user) => user.role === "ISSUER_MANAGER")

  return (
    <div className="grid gap-4 xl:grid-cols-[0.9fr_1.4fr]">
      <div className="space-y-4">
        <Card className="border-red-200 bg-white shadow-sm">
          <CardHeader>
            <CardTitle className="text-red-950">Organization Manager</CardTitle>
            <CardDescription>
              This account owns the issuer organization created from Become the issuer.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex items-start gap-3 rounded-2xl border border-red-100 bg-red-50/60 p-4">
              <div className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-red-700 text-white">
                <ShieldCheck size={18} />
              </div>
              <div className="min-w-0">
                <p className="font-semibold text-red-950">{manager?.fullName ?? session?.user.fullName ?? "Issuer Manager"}</p>
                <p className="mt-1 break-all text-sm text-red-800">{manager?.email ?? session?.user.email}</p>
                <p className="mt-2 text-xs leading-5 text-red-900/75">
                  Managers approve certificates, finalize blockchain issuance, buy slots, and create staff accounts.
                </p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="border-slate-200 bg-white shadow-sm">
          <CardHeader>
            <CardTitle className="text-red-950">Create Staff Account</CardTitle>
            <CardDescription>Create issuer staff accounts under the current organization.</CardDescription>
          </CardHeader>
          <CardContent>
            <form className="space-y-3" onSubmit={handleCreate}>
              <Input
                value={form.fullName}
                onChange={(event) => setForm((prev) => ({ ...prev, fullName: event.target.value }))}
                placeholder="Staff full name"
                required
              />
              <Input
                type="email"
                value={form.email}
                onChange={(event) => setForm((prev) => ({ ...prev, email: event.target.value }))}
                placeholder="staff@organization.com"
                required
              />
              <div className="rounded-xl border border-red-100 bg-red-50 px-3 py-2 text-xs leading-5 text-red-900">
                New accounts are created as <span className="font-semibold">Issuer Staff</span> with default password{" "}
                <span className="font-mono font-semibold">123456</span>. Staff can change it in Security.
              </div>
              <Button className="w-full bg-red-700 text-white hover:bg-red-800" disabled={isCreating}>
                {isCreating ? <Loader2 className="animate-spin" size={16} /> : <UserPlus size={16} />}
                Create staff
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>

      <Card className="border-slate-200 bg-white shadow-sm">
        <CardHeader>
          <CardTitle className="text-red-950">Staff Accounts</CardTitle>
          <CardDescription>Staff can create certificates, upload files, run OCR, and submit for approval.</CardDescription>
        </CardHeader>
        <CardContent>
          {usersQuery.isLoading ? (
            <div className="flex items-center gap-2 text-sm text-slate-500">
              <Loader2 className="animate-spin" size={16} /> Loading users...
            </div>
          ) : usersQuery.isError ? (
            <p className="text-sm text-red-600">
              {usersQuery.error instanceof Error ? usersQuery.error.message : "Failed to load users."}
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500">
                    <th className="px-2 py-3">Name</th>
                    <th className="px-2 py-3">Email</th>
                    <th className="px-2 py-3">Role</th>
                    <th className="px-2 py-3">Status</th>
                    <th className="px-2 py-3">Certificates</th>
                    <th className="px-2 py-3">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {staffUsers.map((user) => (
                    <tr key={user.id} className="border-b border-slate-100">
                      <td className="px-2 py-3 font-semibold text-slate-800">{user.fullName}</td>
                      <td className="px-2 py-3 text-slate-600">{user.email}</td>
                      <td className="px-2 py-3 text-slate-600">Issuer Staff</td>
                      <td className="px-2 py-3 text-slate-600">{user.status}</td>
                      <td className="px-2 py-3 text-slate-600">{user.stats.certificatesCreated}</td>
                      <td className="px-2 py-3">
                        <div className="flex flex-wrap gap-2">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              void handleStatus(
                                user.id,
                                user.status === "ACTIVE" ? "DISABLED" : "ACTIVE"
                              )
                            }
                          >
                            {user.status === "ACTIVE" ? "Disable" : "Enable"}
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            className="border-red-200 text-red-700 hover:bg-red-50"
                            onClick={() => void handleResetPassword(user.id, user.email)}
                            disabled={resettingId === user.id}
                          >
                            {resettingId === user.id ? (
                              <Loader2 className="animate-spin" size={14} />
                            ) : (
                              <KeyRound size={14} />
                            )}
                            Reset password
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                  {staffUsers.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-2 py-8 text-center text-sm text-slate-500">
                        No staff accounts yet.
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
