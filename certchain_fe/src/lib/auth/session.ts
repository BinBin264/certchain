import type { LoginResponse } from "@/types/auth"

const AUTH_STORAGE_KEY = "certchain_auth_session"

export function saveAuthSession(session: LoginResponse) {
  if (typeof window === "undefined") return
  window.localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(session))
}

export function getAuthSession(): LoginResponse | null {
  if (typeof window === "undefined") return null

  const raw = window.localStorage.getItem(AUTH_STORAGE_KEY)
  if (!raw) return null

  try {
    return JSON.parse(raw) as LoginResponse
  } catch {
    return null
  }
}

export function getAccessToken(): string | null {
  return getAuthSession()?.accessToken ?? null
}

export function clearAuthSession() {
  if (typeof window === "undefined") return
  window.localStorage.removeItem(AUTH_STORAGE_KEY)
}

