"use client"

import { useRouter } from "next/navigation"

import { Button } from "@/components/ui/button"

export default function NotFound() {
  const router = useRouter()
  return (
    <div className="flex min-h-[70vh] flex-col items-center justify-center px-4 text-center">
      <h1 className="font-display text-4xl font-bold">Certificate Not Found</h1>
      <p className="mt-3 max-w-xl text-muted-foreground">
        The requested resource does not exist or has not been published publicly.
      </p>
      <Button type="button" className="mt-6" onClick={() => router.push("/")}>
        Back to Home
      </Button>
    </div>
  )
}
