import { useLocale, useTranslations } from 'next-intl'
import { formatTotal } from '@/lib/home/rules'
import { barPercent, formatDeltaPct } from '@/lib/stats/rules'
import { cn } from '@/lib/utils'
import type { Stats } from '../schema'
import { ChartCard, DeltaText } from './chart-card'

type Comparison = Stats['calendar']['week']

function Row({ label, seconds, max, muted }: { label: string; seconds: number; max: number; muted?: boolean }) {
  return (
    <div className="grid grid-cols-[minmax(5.5rem,8rem)_1fr_auto] items-center gap-3 text-sm">
      <span className={cn(muted && 'text-text-muted')}>{label}</span>
      <span aria-hidden="true" className="h-2.5 overflow-hidden rounded-full bg-surface-2">
        <span
          className={cn('block h-full rounded-full', muted ? 'bg-capri-300' : 'bg-capri')}
          style={{ width: `${barPercent(seconds, max)}%` }}
        />
      </span>
      <span className={cn('font-mono', muted && 'text-text-muted')}>{formatTotal(seconds)}</span>
    </div>
  )
}

function Block({ kind, data }: { kind: 'week' | 'month'; data: Comparison }) {
  const t = useTranslations('stats.compare')
  const locale = useLocale()
  const max = Math.max(data.current.totalSeconds, data.previous.totalSeconds, 1)
  const pct = formatDeltaPct(data.delta.secondsPct, locale)
  return (
    <div className="flex flex-col gap-2">
      <Row label={t(kind)} seconds={data.current.totalSeconds} max={max} />
      <Row label={t(`${kind}Previous`)} seconds={data.previous.totalSeconds} max={max} muted />
      <p className="flex flex-wrap items-center gap-x-3 text-xs text-text-muted">
        {pct ? <DeltaText value={data.delta.secondsPct}>{t('delta', { delta: pct })}</DeltaText> : t('noBase')}
        <span>{t('full', { time: formatTotal(data.previousFull.totalSeconds) })}</span>
      </p>
    </div>
  )
}

/** This week and this month against the same elapsed days of the previous one (doc §11). */
export function ComparisonCard({ stats }: { stats: Stats }) {
  const t = useTranslations('stats.compare')
  return (
    <ChartCard title={t('title')}>
      <div className="flex flex-col gap-5">
        <Block kind="week" data={stats.calendar.week} />
        <Block kind="month" data={stats.calendar.month} />
      </div>
      <p className="mt-4 text-xs text-text-muted">{t('note')}</p>
    </ChartCard>
  )
}
