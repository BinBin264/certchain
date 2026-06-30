import type {
  LoginPayload,
  LoginResponse,
  RegisterPayload,
  RegisterResponse,
} from "@/types/auth"
import { saveAuthSession } from "@/lib/auth/session"
import { apiFetch } from "@/lib/api/client"

async function authenticate(payload: LoginPayload): Promise<LoginResponse> {
  const response = await apiFetch<Omit<LoginResponse, "tokenType">>("/auth/login", {
    method: "POST",
    body: JSON.stringify({
      email: payload.email,
      password: payload.password,
    }),
  })

  return {
    ...response,
    tokenType: "Bearer",
  }
}

export async function login(payload: LoginPayload): Promise<LoginResponse> {
  const mapped = await authenticate(payload)

  saveAuthSession(mapped)
  return mapped
}

export async function adminLogin(payload: LoginPayload): Promise<LoginResponse> {
  const mapped = await authenticate(payload)

  if (mapped.user.role !== "ADMIN") {
    throw new Error("This account is not a platform admin.")
  }

  saveAuthSession(mapped)
  return mapped
}

export async function register(payload: RegisterPayload): Promise<RegisterResponse> {
  return apiFetch<RegisterResponse>("/auth/register", {
    method: "POST",
    body: JSON.stringify(payload),
  })
}

export async function verifyOrganizationEmail(token: string): Promise<{ message: string }> {
  const query = new URLSearchParams({ token })
  return apiFetch<{ message: string }>(`/auth/verify-email?${query.toString()}`)
}

export async function resendVerificationEmail(email: string): Promise<{ message: string }> {
  return apiFetch<{ message: string }>("/auth/resend-verification", {
    method: "POST",
    body: JSON.stringify({ email }),
  })
}
