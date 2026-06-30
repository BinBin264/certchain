import { useMutation, useQueryClient } from "@tanstack/react-query"

import { certificateQueryKeys } from "@/hooks/query/certificate.query-keys"
import { revokeCertificate } from "@/lib/api/certificates"
import { notifyError, notifySuccess } from "@/lib/notify"
import type { RevokeCertificatePayload } from "@/types/certificate"

/**
 * Hook mutation revoke chứng chỉ.
 *
 * Payload để sẵn `reason` cho backend thật.
 */
export function useMutationRevokeCertificate() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (params: { id: string; payload?: RevokeCertificatePayload }) =>
      revokeCertificate(params.id, params.payload),
    onSuccess: async (_result, variables) => {
      notifySuccess("Certificate revoked")
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: certificateQueryKeys.list() }),
        queryClient.invalidateQueries({ queryKey: certificateQueryKeys.detail(variables.id) }),
      ])
    },
    onError: (error) => {
      notifyError(error, "Failed to revoke certificate.")
    },
  })
}
