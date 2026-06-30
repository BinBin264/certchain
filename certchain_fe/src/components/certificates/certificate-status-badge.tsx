import { Badge } from "@/components/ui/badge"
import type { CertificateStatus } from "@/types/certificate"

interface Props {
  status: CertificateStatus
}

const statusConfig: Record<
  CertificateStatus,
  { tone: "success" | "warning" | "danger"; label: string }
> = {
  ISSUED: {
    tone: "success",
    label: "Issued",
  },
  PENDING_REVIEW: {
    tone: "warning",
    label: "Pending",
  },
  REVOKED: {
    tone: "danger",
    label: "Revoked",
  },
}

export function CertificateStatusBadge({ status }: Props) {
  const item = statusConfig[status]
  return <Badge tone={item.tone}>{item.label}</Badge>
}
