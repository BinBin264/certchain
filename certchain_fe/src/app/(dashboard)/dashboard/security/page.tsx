"use client"

import { FormEvent, useState } from "react"
import { useRouter } from "next/navigation"
import { KeyRound, Loader2 } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { changeCurrentUserPassword } from "@/lib/api/users"
import { clearAuthSession, getAuthSession } from "@/lib/auth/session"
import { notifyError, notifySuccess } from "@/lib/notify"

export default function DashboardSecurityPage() {
  const router = useRouter()
  const session = getAuthSession()
  const [passwordForm, setPasswordForm] = useState({
    currentPassword: "",
    newPassword: "",
    confirmPassword: "",
  })
  const [isChangingPassword, setIsChangingPassword] = useState(false)

  function handleSignOut() {
    clearAuthSession()
    router.replace("/login")
  }

  async function handleChangePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    if (passwordForm.newPassword !== passwordForm.confirmPassword) {
      notifyError(new Error("New password confirmation does not match."))
      return
    }

    setIsChangingPassword(true)
    try {
      await changeCurrentUserPassword({
        currentPassword: passwordForm.currentPassword,
        newPassword: passwordForm.newPassword,
      })
      setPasswordForm({ currentPassword: "", newPassword: "", confirmPassword: "" })
      notifySuccess("Password changed", "Please use the new password from your next login.")
    } catch (error) {
      notifyError(error, "Change password failed.")
    } finally {
      setIsChangingPassword(false)
    }
  }

  return (
    <div className="max-w-3xl space-y-5">
      <Card className="border-slate-200 bg-white shadow-sm">
        <CardHeader>
          <CardTitle className="text-[#0F2D65]">Change Password</CardTitle>
          <CardDescription>Update your account password after first login or password reset.</CardDescription>
        </CardHeader>
        <CardContent>
          <form className="grid gap-3" onSubmit={handleChangePassword}>
            <Input
              type="password"
              value={passwordForm.currentPassword}
              onChange={(event) =>
                setPasswordForm((prev) => ({ ...prev, currentPassword: event.target.value }))
              }
              placeholder="Current password"
              minLength={6}
              required
            />
            <Input
              type="password"
              value={passwordForm.newPassword}
              onChange={(event) =>
                setPasswordForm((prev) => ({ ...prev, newPassword: event.target.value }))
              }
              placeholder="New password"
              minLength={6}
              required
            />
            <Input
              type="password"
              value={passwordForm.confirmPassword}
              onChange={(event) =>
                setPasswordForm((prev) => ({ ...prev, confirmPassword: event.target.value }))
              }
              placeholder="Confirm new password"
              minLength={6}
              required
            />
            <Button
              type="submit"
              className="w-fit bg-[#0F2D65] text-white hover:bg-[#0B1F4A]"
              disabled={isChangingPassword}
            >
              {isChangingPassword ? (
                <Loader2 size={16} className="mr-2 animate-spin" />
              ) : (
                <KeyRound size={16} className="mr-2" />
              )}
              Change password
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card className="border-slate-200 bg-white shadow-sm">
        <CardHeader>
          <CardTitle className="text-[#0F2D65]">Security</CardTitle>
          <CardDescription>Session and account access controls.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
            <p className="text-sm font-semibold text-slate-800">Current session</p>
            <p className="mt-1 text-sm text-slate-500">
              {session?.accessToken
                ? "This browser has an active CertChain session."
                : "No active session was found in this browser."}
            </p>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <SecurityRow label="Access token" value={session?.accessToken ? "Stored locally" : "Missing"} />
            <SecurityRow label="Refresh token" value={session?.refreshToken ? "Stored locally" : "Missing"} />
            <SecurityRow label="Role" value={session?.user.role ?? "-"} />
            <SecurityRow label="Email" value={session?.user.email ?? "-"} />
          </div>

          <Button type="button" className="bg-red-600 text-white hover:bg-red-700" onClick={handleSignOut}>
            Sign out
          </Button>
        </CardContent>
      </Card>
    </div>
  )
}

function SecurityRow({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">{label}</p>
      <p className="mt-1 break-all text-sm text-slate-700">{value}</p>
    </div>
  )
}
