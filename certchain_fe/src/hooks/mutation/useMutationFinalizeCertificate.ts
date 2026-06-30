import { useMutation, useQueryClient } from "@tanstack/react-query"

import { certificateQueryKeys } from "@/hooks/query/certificate.query-keys"
import { finalizeCertificate } from "@/lib/api/certificates"
import { notifyError, notifySuccess } from "@/lib/notify"

/**
 * Hook mutation finalize chứng chỉ.
 *
 * Ví dụ dùng:
 * `mutate({ id: "CC-2026-0001" })`
 */
export function useMutationFinalizeCertificate() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({ id }: { id: string }) => finalizeCertificate(id),
    onSuccess: async (updated) => {
      notifySuccess("Certificate finalized")
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: certificateQueryKeys.list() }),
        queryClient.invalidateQueries({ queryKey: certificateQueryKeys.detail(updated.id) }),
      ])
    },
    onError: (error) => {
      notifyError(error, "Failed to finalize certificate.")
    },
  })
}
