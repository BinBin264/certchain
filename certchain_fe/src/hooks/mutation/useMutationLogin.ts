import { useMutation } from "@tanstack/react-query"

import { login } from "@/lib/api/auth"
import type { LoginPayload } from "@/types/auth"

/** Hook mutation login against backend auth API. */
export function useMutationLogin() {
  return useMutation({
    mutationFn: (payload: LoginPayload) => login(payload),
  })
}
