import { AuthShell } from "@/components/auth"

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <AuthShell
      title="Secure Access"
      subtitle="Sign in or register your organization to issue and manage certificates."
    >
      {children}
    </AuthShell>
  )
}
