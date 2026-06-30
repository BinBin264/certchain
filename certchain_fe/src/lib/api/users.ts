import { apiFetch } from "@/lib/api/client"

export type IssuerUserRole = "ISSUER_STAFF" | "ISSUER_MANAGER"
export type IssuerUserStatus = "ACTIVE" | "DISABLED" | "PENDING_INVITE"

export interface IssuerUser {
  id: string
  fullName: string
  email: string
  role: IssuerUserRole
  status: IssuerUserStatus
  lastLoginAt: string | null
  createdAt: string
  stats: {
    certificatesCreated: number
  }
}

export interface CreateIssuerUserPayload {
  fullName: string
  email: string
  role?: IssuerUserRole
}

export function getIssuerUsers(): Promise<IssuerUser[]> {
  return apiFetch<IssuerUser[]>("/users")
}

export function createIssuerUser(payload: CreateIssuerUserPayload): Promise<IssuerUser> {
  return apiFetch<IssuerUser>("/users", {
    method: "POST",
    body: JSON.stringify(payload),
  })
}

export function updateIssuerUserRole(id: string, role: IssuerUserRole): Promise<IssuerUser> {
  return apiFetch<IssuerUser>(`/users/${encodeURIComponent(id)}/role`, {
    method: "PATCH",
    body: JSON.stringify({ role }),
  })
}

export function updateIssuerUserStatus(
  id: string,
  status: IssuerUserStatus
): Promise<IssuerUser> {
  return apiFetch<IssuerUser>(`/users/${encodeURIComponent(id)}/status`, {
    method: "PATCH",
    body: JSON.stringify({ status }),
  })
}

export function resetIssuerStaffPassword(
  id: string
): Promise<IssuerUser & { temporaryPassword: string }> {
  return apiFetch<IssuerUser & { temporaryPassword: string }>(
    `/users/${encodeURIComponent(id)}/reset-password`,
    { method: "POST" }
  )
}

export function changeCurrentUserPassword(payload: {
  currentPassword: string
  newPassword: string
}): Promise<{ message: string }> {
  return apiFetch<{ message: string }>("/users/me/password", {
    method: "PATCH",
    body: JSON.stringify(payload),
  })
}
