import { useMutation, useQueryClient } from "@tanstack/react-query"

import { certificateQueryKeys } from "@/hooks/query/certificate.query-keys"
import { createCertificate } from "@/lib/api/certificates"
import { notifyError, notifySuccess } from "@/lib/notify"
import type { CreateCertificatePayload } from "@/types/certificate"

/**
 * Hook mutation tạo chứng chỉ mới.
 *
 * Tác dụng:
 * - Gọi API create.
 * - Tự invalidates list để UI cập nhật lại.
 */
export function useMutationCreateCertificate() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (payload: CreateCertificatePayload) => createCertificate(payload),
    onSuccess: async () => {
      notifySuccess("Certificate created")
      await queryClient.invalidateQueries({ queryKey: certificateQueryKeys.list() })
    },
    onError: (error) => {
      notifyError(error, "Failed to create certificate.")
    },
  })
}
