import { VerifyEmailPageClient } from "@/components/auth/verify-email-page-client"

export default function VerifyEmailPage({
  searchParams,
}: {
  searchParams: { token?: string }
}) {
  return <VerifyEmailPageClient token={searchParams.token ?? ""} />
}

