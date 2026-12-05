import type { Metadata } from 'next'
import { notFound, redirect } from 'next/navigation'
import { getFormatter, getLocale, getTranslations } from 'next-intl/server'
import { PublicProfileCard } from '@/features/profile/components/public-profile-card'
import { buildLoginRedirect } from '@/lib/auth/routes'
import { getPublicEnv } from '@/lib/env'
import { parsePublicStats } from '@/lib/stats/public'
import { avatarPublicUrl, parsePublicCard, resolvePublicNickname } from '@/lib/profile/rules'
import { createClient } from '@/lib/supabase/server'

type Props = { params: Promise<{ nickname: string }> }

/** Static on purpose: the title must not depend on (or leak) whether the user exists or is visible. */
export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('publicProfile')
  return { title: t('metaTitle'), robots: { index: false, follow: false } }
}

/**
 * Public profile. The data comes only from `public_profile_card` (visibility rules live in SQL), which needs a
 * signed-in viewer. Unknown, private and unreadable profiles all end in the same `notFound()`.
 */
export default async function PublicProfilePage({ params }: Props) {
  const nickname = resolvePublicNickname((await params).nickname)
  if (!nickname) notFound()

  const supabase = await createClient()
  const { data: claims } = await supabase.auth.getClaims()
  if (!claims?.claims.sub) redirect(buildLoginRedirect(`/u/${nickname}`, ''))

  const { data, error } = await supabase.rpc('public_profile_card', { p_nickname: nickname })
  const card = error ? null : parsePublicCard(data)
  if (!card) notFound()

  // Shared stats: the SQL function applies profile + stats visibility; any failure reads as "not available".
  const { data: statsRows, error: statsError } = await supabase.rpc('public_profile_stats', { p_nickname: nickname })
  const stats = statsError ? null : parsePublicStats(statsRows)

  const [format, locale] = await Promise.all([getFormatter(), getLocale()])
  const country = card.countryCode ? new Intl.DisplayNames([locale], { type: 'region' }).of(card.countryCode) : null
  return (
    <PublicProfileCard
      card={card}
      avatarUrl={avatarPublicUrl(getPublicEnv().NEXT_PUBLIC_SUPABASE_URL, card.avatarPath)}
      country={country ?? null}
      memberSince={format.dateTime(new Date(card.createdAt), { dateStyle: 'long', timeZone: 'UTC' })}
      stats={stats}
    />
  )
}
