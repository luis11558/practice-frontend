import type { ReactNode } from 'react'
import { getTranslations } from 'next-intl/server'
import { Logo } from '@/components/brand/logo'
import { LocaleSwitcher } from '@/components/layout/locale-switcher'

/** Bitácora auth shell (design/practice-app/04-auth.html): brand panel from `lg`, single column below. */
export default async function AuthLayout({ children }: { children: ReactNode }) {
  const common = await getTranslations('common')
  const t = await getTranslations('auth.brand')

  return (
    <div className="grid min-h-dvh lg:grid-cols-2">
      <aside
        aria-label={common('appName')}
        className="hidden flex-col justify-between bg-[radial-gradient(120%_90%_at_0%_0%,#0a7faa_0%,#003a52_55%,#03222f_100%)] p-10 text-[#eaf2f7] lg:flex"
      >
        <Logo />
        <div>
          <p className="text-4xl leading-tight font-semibold tracking-tight">{common('tagline')}</p>
          <p className="mt-3 max-w-sm text-[#bfd3de]">{t('description')}</p>
        </div>
        <p className="text-xs text-[#8fb3c4]">{t('footer')}</p>
      </aside>

      <main className="flex min-w-0 flex-col bg-surface px-6 pt-6 pb-10 sm:px-12 lg:px-14">
        <div className="flex items-center justify-between">
          <Logo className="lg:invisible" />
          <LocaleSwitcher />
        </div>
        <div className="mx-auto my-auto flex w-full max-w-sm flex-col gap-5 py-8">{children}</div>
      </main>
    </div>
  )
}
