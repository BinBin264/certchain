import { OCRReviewPage } from "@/components/certificates/review"

export default function DashboardCertificateOCRReviewRoute({
  params,
}: {
  params: { id: string }
}) {
  return <OCRReviewPage certificateId={params.id} />
}

