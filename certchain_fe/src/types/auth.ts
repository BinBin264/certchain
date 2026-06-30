/**
 * Type cho auth request/response.
 * Dùng cho login/register và các hook mutation auth.
 */
export interface LoginPayload {
  email: string
  password: string
  rememberMe?: boolean
}

export type UserRole = "ISSUER_STAFF" | "ISSUER_MANAGER" | "ADMIN"
export type UserStatus = "ACTIVE" | "DISABLED" | "PENDING_INVITE"

export interface LoginResponse {
  accessToken: string
  refreshToken: string
  tokenType: "Bearer"
  user: {
    id: string
    fullName: string
    email: string
    role: UserRole
    organizationId: string
  }
}

export interface RegisterPayload {
  fullName: string
  organizationName: string
  email: string
  password: string
}

export interface RegisterResponse {
  id: string
  email: string
  fullName: string
  organizationName: string
  status: UserStatus
}
