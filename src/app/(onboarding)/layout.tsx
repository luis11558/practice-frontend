import { redirect } from 'next/navigation'
import type { ReactNode } from 'react'
import { Logo } from '@/components/brand/logo'
import { LocaleSwitcher } from '@/components/layout/locale-switcher'
import { createClient } from '@/lib/supabase/server'

/** Standalone shell for the onboarding flow (no app navigation). Claims are verified, not trusted from the proxy. */
export default async function OnboardingLayout({ children }: { children: ReactNode }) {
  const supabase = await createClient()
  const { data } = await supabase.auth.getClaims()
  if (!data?.claims) redirect('/login')

  return (
    <div className="flex min-h-dvh flex-col bg-surface">
      <header className="mx-auto flex w-full max-w-3xl items-center justify-between px-6 pt-6">
        <Logo />
        <LocaleSwitcher />
      </header>
      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col px-6 pt-6 pb-10">{children}</main>
    </div>
  )
}
