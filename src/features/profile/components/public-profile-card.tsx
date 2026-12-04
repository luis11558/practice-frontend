import { getTranslations } from 'next-intl/server'
import { PublicStatsBlock } from '@/features/stats/components/public-stats'
import type { PublicCard } from '@/lib/profile/rules'
import type { PublicStats } from '@/lib/stats/public'

/** Read-only public card. Only the fields `public_profile_card` returns exist here: no email, timezone or notes. */
export async function PublicProfileCard({
  card,
  avatarUrl,
  country,
  memberSince,
  stats,
}: {
  card: PublicCard
  avatarUrl: string | null
  country: string | null
  memberSince: string
  stats: PublicStats | null
}) {
  const t = await getTranslations('publicProfile')
  const name = card.displayName ?? card.nickname

  return (
    <article className="rounded-card border border-border bg-surface p-6 shadow-card sm:p-8">
      <div className="flex items-center gap-4">
        <span className="grid size-20 shrink-0 place-items-center overflow-hidden rounded-full bg-capri-50 text-2xl font-semibold text-capri-dark">
          {avatarUrl ? (
            // eslint-disable-next-line @next/next/no-img-element -- user upload from a public Storage bucket
            <img src={avatarUrl} alt={t('avatarAlt', { name })} className="size-full object-cover" />
          ) : (
            <span aria-hidden="true">{name.slice(0, 1).toUpperCase()}</span>
          )}
        </span>
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold text-balance">{name}</h1>
          <p className="text-text-muted">@{card.nickname}</p>
          <p className="mt-1 text-sm text-text-muted">
            {[country, t('memberSince', { date: memberSince })].filter(Boolean).join(' · ')}
          </p>
        </div>
      </div>

      {card.bio ? <p className="mt-5 text-base text-pretty whitespace-pre-line">{card.bio}</p> : null}

      <section aria-labelledby="public-instruments" className="mt-6">
        <h2 id="public-instruments" className="mb-2 text-sm font-semibold text-text-muted">
          {t('instruments')}
        </h2>
        {card.instruments.length === 0 ? (
          <p className="text-sm text-text-muted">{t('noInstruments')}</p>
        ) : (
          <ul className="flex flex-wrap gap-2">
            {card.instruments.map((instrument) => (
              <li
                key={`${instrument.family}:${instrument.name}`}
                className={
                  instrument.isPrimary
                    ? 'inline-flex min-h-8 items-center rounded-full bg-primary px-3 text-sm font-semibold text-primary-foreground'
                    : 'inline-flex min-h-8 items-center rounded-full border border-border px-3 text-sm'
                }
              >
                {instrument.name}
                {instrument.isPrimary ? <span className="ml-1.5 text-xs font-medium">· {t('primary')}</span> : null}
              </li>
            ))}
          </ul>
        )}
      </section>

      <PublicStatsBlock stats={stats} />
    </article>
  )
}
