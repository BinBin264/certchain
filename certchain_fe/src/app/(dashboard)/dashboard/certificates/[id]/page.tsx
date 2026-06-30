import { CertificateDetailPage } from "@/components/certificates/detail"

export default function DashboardCertificateDetailPage({
  params,
}: {
  params: { id: string }
}) {
  return <CertificateDetailPage certificateId={params.id} />
}
