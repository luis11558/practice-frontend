'use client'

import { QueryClientProvider } from '@tanstack/react-query'
import { ThemeProvider } from 'next-themes'
import { useState, type ReactNode } from 'react'
import { makeQueryClient } from '@/lib/query/client'

/** `nonce` (from the CSP header) lets next-themes' inline no-flash script run under `strict-dynamic`. */
export function AppProviders({ children, nonce }: { children: ReactNode; nonce?: string | undefined }) {
  // One QueryClient per browser session (created lazily, stable across re-renders).
  const [queryClient] = useState(makeQueryClient)

  return (
    <ThemeProvider nonce={nonce} attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    </ThemeProvider>
  )
}
