import { toast } from "sonner"

export function extractErrorMessage(error: unknown, fallback = "Something went wrong.") {
  if (!(error instanceof Error)) {
    return fallback
  }

  const match = error.message.match(/"message":"([^"]+)"/)
  return match?.[1] ?? error.message ?? fallback
}

export function notifySuccess(message: string, description?: string) {
  toast.success(message, { description })
}

export function notifyError(error: unknown, fallback?: string) {
  toast.error(extractErrorMessage(error, fallback))
}

export function notifyInfo(message: string, description?: string) {
  toast(message, { description })
}

