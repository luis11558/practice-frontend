import { getTranslations } from 'next-intl/server'
import { formatTotal } from '@/lib/home/rules'
import type { PublicStats } from '@/lib/stats/public'

/**
 * Shared stats block of the public profile (doc §5). Totals and streaks only (the SQL function exposes nothing
 * else). `null` = not shared / unavailable, with one neutral sentence whatever the reason.
 */
export async function PublicStatsBlock({ stats }: { stats: PublicStats | null }) {
  const t = await getTranslations('publicProfile.stats')

  return (
    <section aria-labelledby="public-stats" className="mt-6">
      <h2 id="public-stats" className="mb-2 text-sm font-semibold text-text-muted">
        {t('title')}
      </h2>
      {stats === null ? (
        <p className="text-sm text-text-muted">{t('unavailable')}</p>
      ) : (
        <>
          <dl className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            <Item
              label={t('total')}
              value={formatTotal(stats.totalSeconds)}
              hint={t('last30Sessions', { count: stats.sessionsCount })}
            />
            <Item
              label={t('last30')}
              value={formatTotal(stats.last30Seconds)}
              hint={t('last30Sessions', { count: stats.last30Sessions })}
            />
            <Item label={t('streak')} value={t('days', { count: stats.currentStreak })} />
            <Item label={t('record')} value={t('days', { count: stats.longestStreak })} />
          </dl>
          <p className="mt-2 text-xs text-text-muted">{t('note')}</p>
        </>
      )}
    </section>
  )
}

function Item({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-card border border-border p-3">
      <dt className="text-xs text-text-muted">{label}</dt>
      <dd className="mt-1">
        <span className="block text-lg font-bold whitespace-nowrap">{value}</span>
        {hint ? <span className="block text-xs text-text-muted">{hint}</span> : null}
      </dd>
    </div>
  )
}
