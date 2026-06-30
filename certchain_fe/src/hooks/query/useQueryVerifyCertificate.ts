import { useQuery } from "@tanstack/react-query"

import { certificateQueryKeys } from "@/hooks/query/certificate.query-keys"
import { verifyCertificate } from "@/lib/api/certificates"
import type { VerifyCertificatePayload } from "@/types/certificate"

/**
 * Hook query verify theo id/hash.
 *
 * Mẹo:
 * - Không auto chạy khi input rỗng.
 * - Dùng `refetch()` khi muốn verify theo thao tác bấm nút.
 */
export function useQueryVerifyCertificate(input: VerifyCertificatePayload) {
  const hasInput = Boolean(input.certificateId || input.hash)

  return useQuery({
    queryKey: certificateQueryKeys.verify(input),
    queryFn: () => verifyCertificate(input),
    enabled: hasInput,
  })
}
