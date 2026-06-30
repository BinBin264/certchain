"use client"

import { Suspense } from "react"
import { useState } from "react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { ThemeProvider } from "next-themes"
import { Toaster } from "sonner"

import { TopRouteLoader } from "@/components/layout/top-route-loader"

export function Providers({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            refetchOnWindowFocus: false,
          },
        },
      })
  )

  return (
    <ThemeProvider attribute="class" defaultTheme="light" enableSystem>
      <QueryClientProvider client={queryClient}>
        <Suspense fallback={null}>
          <TopRouteLoader />
        </Suspense>
        {children}
        <Toaster
          position="bottom-right"
          richColors
          closeButton
          expand={false}
          toastOptions={{
            duration: 3500,
          }}
        />
      </QueryClientProvider>
    </ThemeProvider>
  )
}
