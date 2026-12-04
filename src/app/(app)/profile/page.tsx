import { User } from 'lucide-react'
import type { Metadata } from 'next'
import { getTranslations } from 'next-intl/server'
import { EmptyState } from '@/components/layout/empty-state'
import { LocaleSwitcher } from '@/components/layout/locale-switcher'
import { ThemeToggle } from '@/components/layout/theme-toggle'
import { LogoutButton } from '@/features/auth/components/logout-button'

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('pages.profile')
  return { title: t('title') }
}

export default async function ProfilePage() {
  const t = await getTranslations('pages.profile')
  const prefs = await getTranslations('preferences')
  const common = await getTranslations('common')

  return (
    <div className="flex flex-col gap-6">
      <EmptyState
        icon={<User className="size-6" />}
        badge={common('comingSoon')}
        title={t('title')}
        description={t('description')}
        hint={t('hint')}
      />
      <section
        aria-labelledby="preferences-heading"
        className="rounded-card border border-border bg-surface p-6 shadow-card"
      >
        <h2 id="preferences-heading" className="mb-4 text-base font-semibold">
          {t('preferences')}
        </h2>
        <div className="flex flex-col gap-5 sm:flex-row sm:gap-10">
          <div className="flex flex-col gap-2">
            <span className="text-sm text-text-muted">{prefs('theme')}</span>
            <ThemeToggle />
          </div>
          <div className="flex flex-col gap-2">
            <span className="text-sm text-text-muted">{prefs('language')}</span>
            <LocaleSwitcher />
          </div>
        </div>
      </section>
      <section
        aria-labelledby="account-heading"
        className="rounded-card border border-border bg-surface p-6 shadow-card"
      >
        <h2 id="account-heading" className="mb-1 text-base font-semibold">
          {t('account')}
        </h2>
        <p className="mb-4 text-sm text-text-muted">{t('accountHint')}</p>
        <LogoutButton />
      </section>
    </div>
  )
}
