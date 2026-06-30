import { useQuery } from "@tanstack/react-query"

import { getIssuerCertificateDetail } from "@/lib/api/certificates"
import { certificateQueryKeys } from "@/hooks/query/certificate.query-keys"

/**
 * Hook query lấy chi tiết 1 chứng chỉ.
 *
 * Trả về:
 * - data: CertificateRecord | undefined
 * - isLoading / isError / error
 */
export function useQueryCertificateDetail(certificateId?: string) {
  return useQuery({
    queryKey: certificateQueryKeys.detail(certificateId ?? ""),
    queryFn: () => getIssuerCertificateDetail(certificateId as string),
    enabled: Boolean(certificateId),
  })
}
