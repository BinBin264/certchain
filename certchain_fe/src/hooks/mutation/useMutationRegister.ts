import { useMutation } from "@tanstack/react-query"

import { register } from "@/lib/api/auth"
import type { RegisterPayload } from "@/types/auth"

/** Hook mutation register against backend auth API. */
export function useMutationRegister() {
  return useMutation({
    mutationFn: (payload: RegisterPayload) => register(payload),
  })
}
