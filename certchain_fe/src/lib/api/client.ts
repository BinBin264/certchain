import { getAccessToken } from "@/lib/auth/session"

const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_BASE_URL?.replace(/\/$/, "") ??
  "http://localhost:4000"

export async function apiFetch<T>(
  path: string,
  init?: RequestInit
): Promise<T> {
  const headers = new Headers(init?.headers)
  const token = getAccessToken()
  const isMultipart =
    typeof FormData !== "undefined" && init?.body instanceof FormData

  if (!headers.has("Content-Type") && init?.body && !isMultipart) {
    headers.set("Content-Type", "application/json")
  }

  if (token && !headers.has("Authorization")) {
    headers.set("Authorization", `Bearer ${token}`)
  }

  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    headers,
    cache: "no-store",
  })

  const bodyText = await response.text()

  if (!response.ok) {
    throw new Error(`API ${response.status}: ${bodyText || response.statusText}`)
  }

  if (!bodyText) {
    return undefined as T
  }

  return JSON.parse(bodyText) as T
}
