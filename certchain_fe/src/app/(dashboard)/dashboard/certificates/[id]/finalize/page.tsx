import { FinalizeCertificatePage } from "@/components/certificates/finalize"

export default function DashboardFinalizeCertificateRoute({
  params,
}: {
  params: { id: string }
}) {
  return <FinalizeCertificatePage certificateId={params.id} />
}

