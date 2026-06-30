import { useQuery } from "@tanstack/react-query"

import { getCertificates } from "@/lib/api/certificates"
import { certificateQueryKeys } from "@/hooks/query/certificate.query-keys"

/**
 * Hook query lấy danh sách chứng chỉ.
 *
 * Dùng khi:
 * - Trang list certificates
 * - Dashboard overview cần count theo status
 */
export function useQueryCertificates() {
  return useQuery({
    queryKey: certificateQueryKeys.list(),
    queryFn: getCertificates,
  })
}
