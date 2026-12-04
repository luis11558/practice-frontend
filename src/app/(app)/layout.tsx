import { redirect } from 'next/navigation'
import type { ReactNode } from 'react'
import { AppShell } from '@/components/layout/app-shell'
import { isOnboardingComplete } from '@/lib/onboarding/status'
import { createClient } from '@/lib/supabase/server'

/**
 * Defence in depth: `proxy.ts` already redirects anonymous users, but private pages never rely on it alone.
 * `getClaims()` verifies the JWT signature locally (JWKS), unlike `getSession()` which only reads the cookie.
 */
export default async function AppLayout({ children }: { children: ReactNode }) {
  const supabase = await createClient()
  const { data } = await supabase.auth.getClaims()
  if (!data?.claims) redirect('/login')
  // UX guard only (the column is user-writable): users who have not finished onboarding go to the wizard.
  if (!(await isOnboardingComplete(supabase))) redirect('/onboarding')

  return <AppShell>{children}</AppShell>
}
