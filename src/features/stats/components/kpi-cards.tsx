import { useLocale, useTranslations } from 'next-intl'
import { formatTotal, longDayLabel, streakCopyKey } from '@/lib/home/rules'
import { formatDeltaPct, formatSigned } from '@/lib/stats/rules'
import type { Stats } from '../schema'
import { DeltaText } from './chart-card'

function Kpi({ label, value, children }: { label: string; value: string; children?: React.ReactNode }) {
  return (
    <div className="rounded-card border border-border bg-surface p-3.5 shadow-card">
      <dt className="text-xs text-text-muted">{label}</dt>
      <dd className="mt-1.5">
        <span className="block text-xl font-bold whitespace-nowrap">{value}</span>
        <span className="mt-1 block min-h-4 text-xs text-text-muted">{children}</span>
      </dd>
    </div>
  )
}

/** The five cards of doc §11. Totals follow the selected period; the streaks are the user's current ones. */
export function KpiCards({ stats }: { stats: Stats }) {
  const t = useTranslations('stats.kpi')
  const tStreak = useTranslations('home.streak')
  const locale = useLocale()
  const { totals, previous, streak } = stats
  const pct = formatDeltaPct(previous?.delta.secondsPct ?? null, locale)

  return (
    <dl className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5">
      <Kpi label={t('hours')} value={formatTotal(totals.totalSeconds)}>
        {previous ? (
          pct ? (
            <DeltaText value={previous.delta.secondsPct}>{t('vsPrevious', { delta: pct })}</DeltaText>
          ) : (
            t('noBase')
          )
        ) : (
          t('allTime')
        )}
      </Kpi>
      <Kpi label={t('sessions')} value={String(totals.sessionsCount)}>
        {previous ? (
          <DeltaText value={previous.delta.sessions}>
            {t('vsPrevious', { delta: formatSigned(previous.delta.sessions, locale) })}
          </DeltaText>
        ) : (
          t('allTime')
        )}
      </Kpi>
      <Kpi label={t('avg')} value={formatTotal(totals.avgSessionSeconds)}>
        {t('perSession')}
      </Kpi>
      <Kpi label={t('streak')} value={tStreak('days', { count: streak.current })}>
        {tStreak(`copy.${streakCopyKey({ status: streak.status, practicedToday: streak.status === 'alive_today' })}`)}
      </Kpi>
      <Kpi label={t('best')} value={tStreak('days', { count: Math.max(streak.longest, streak.current) })}>
        {streak.longestEnd ? t('bestEnd', { date: longDayLabel(streak.longestEnd, locale) }) : t('noRecord')}
      </Kpi>
    </dl>
  )
}
