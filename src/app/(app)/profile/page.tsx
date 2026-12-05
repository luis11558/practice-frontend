import { ExternalLink } from 'lucide-react'
import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { getFormatter, getLocale, getTranslations } from 'next-intl/server'
import type { ReactNode } from 'react'
import { buttonVariants } from '@/components/ui/button'
import { InstallCard } from '@/features/offline/components/install-card'
import { OfflineSnapshot } from '@/features/offline/components/offline-snapshot'
import { LogoutButton } from '@/features/auth/components/logout-button'
import { InstrumentsSection } from '@/features/profile/components/instruments-section'
import { PreferencesForm } from '@/features/profile/components/preferences-form'
import { ProfileForm } from '@/features/profile/components/profile-form'
import { loadProfileData } from '@/features/profile/data'
import { getPublicEnv } from '@/lib/env'
import { avatarPublicUrl } from '@/lib/profile/rules'
import { createClient } from '@/lib/supabase/server'

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('pages.profile')
  return { title: t('title') }
}

function Section({
  id,
  title,
  description,
  children,
}: {
  id: string
  title: string
  description?: string
  children: ReactNode
}) {
  return (
    <section aria-labelledby={id} className="rounded-card border border-border bg-surface p-6 shadow-card">
      <h2 id={id} className="text-base font-semibold">
        {title}
      </h2>
      {description ? <p className="mt-1 mb-4 text-sm text-text-muted">{description}</p> : <div className="mb-4" />}
      {children}
    </section>
  )
}

export default async function ProfilePage() {
  const supabase = await createClient()
  const { data: claims } = await supabase.auth.getClaims()
  const userId = claims?.claims.sub
  if (!userId) redirect('/login')

  const [t, format, locale, data] = await Promise.all([
    getTranslations('pages.profile'),
    getFormatter(),
    getLocale(),
    loadProfileData(supabase, userId),
  ])
  const { profile } = data
  const avatarUrl = avatarPublicUrl(getPublicEnv().NEXT_PUBLIC_SUPABASE_URL, profile.avatarPath)
  const country = profile.countryCode
    ? new Intl.DisplayNames([locale], { type: 'region' }).of(profile.countryCode)
    : null
  // UTC so the day shown never depends on the server's time zone.
  const memberSince = format.dateTime(new Date(profile.createdAt), { dateStyle: 'long', timeZone: 'UTC' })
  const items = data.instruments.map((row) => ({
    id: row.id,
    name: row.name,
    family: row.family,
    sort_order: row.sort_order,
    custom: row.owner_id !== null,
  }))

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold text-balance">{profile.displayName ?? t('title')}</h1>
          {profile.nickname ? <p className="text-text-muted">@{profile.nickname}</p> : null}
          <p className="mt-1 text-sm text-text-muted">
            {[country, t('memberSince', { date: memberSince })].filter(Boolean).join(' · ')}
          </p>
        </div>
        {profile.nickname ? (
          <Link href={`/u/${profile.nickname}`} className={buttonVariants({ variant: 'outline' })}>
            <ExternalLink aria-hidden="true" />
            {t('viewPublic')}
          </Link>
        ) : null}
      </header>

      <OfflineSnapshot name="profile" data={{ displayName: profile.displayName, nickname: profile.nickname }} />
      <InstallCard />

      <Section id="identity-heading" title={t('identity')} description={t('identityHint')}>
        <ProfileForm
          userId={userId}
          initial={{
            nickname: profile.nickname ?? '',
            displayName: profile.displayName ?? '',
            bio: profile.bio ?? '',
            countryCode: profile.countryCode ?? '',
            avatarPath: profile.avatarPath,
            avatarUrl,
          }}
        />
      </Section>

      <Section id="instruments-heading" title={t('instruments')} description={t('instrumentsHint')}>
        <InstrumentsSection
          userId={userId}
          items={items}
          initial={{ primary: data.primary, secondary: data.secondary }}
        />
      </Section>

      <Section id="preferences-heading" title={t('preferences')} description={t('preferencesHint')}>
        <PreferencesForm userId={userId} settings={data.settings} preferences={data.preferences} />
      </Section>

      <Section id="account-heading" title={t('account')} description={t('accountHint')}>
        <LogoutButton />
      </Section>
    </div>
  )
}
