import Link from 'next/link'
import { getTranslations } from 'next-intl/server'
import type { ReactNode } from 'react'
import { Logo } from '@/components/brand/logo'
import { LocaleSwitcher } from '@/components/layout/locale-switcher'

/** Minimal shell for public profile pages (no app navigation). */
export default async function PublicProfileLayout({ children }: { children: ReactNode }) {
  const t = await getTranslations('common')
  return (
    <div className="flex min-h-dvh flex-col bg-background">
      <header className="flex items-center justify-between px-6 py-4">
        <Link href="/" aria-label={t('appName')} className="inline-flex min-h-11 items-center">
          <Logo />
        </Link>
        <LocaleSwitcher />
      </header>
      <main id="main" className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-6 px-6 pb-12">
        {children}
      </main>
    </div>
  )
}
