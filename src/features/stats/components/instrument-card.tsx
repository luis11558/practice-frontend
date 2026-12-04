import { useTranslations } from 'next-intl'
import { formatTotal } from '@/lib/home/rules'
import { barPercent } from '@/lib/stats/rules'
import type { Stats } from '../schema'
import { ChartCard } from './chart-card'

/** Sessions and time per instrument in the selected period (doc §11: "Sesiones por instrumento"). */
export function InstrumentCard({ stats }: { stats: Stats }) {
  const t = useTranslations('stats.instruments')
  const items = stats.byInstrument
  const max = Math.max(1, ...items.map((item) => item.totalSeconds))
  return (
    <ChartCard title={t('title')}>
      {items.length === 0 ? (
        <p className="text-sm text-text-muted">{t('empty')}</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {items.map((item) => (
            <li key={item.instrumentId} className="grid grid-cols-[minmax(5.5rem,9rem)_1fr] items-center gap-3 text-sm">
              <span className="truncate font-medium">{item.name}</span>
              <span className="flex flex-col gap-1">
                <span aria-hidden="true" className="h-2.5 overflow-hidden rounded-full bg-surface-2">
                  <span
                    className="block h-full rounded-full bg-capri"
                    style={{ width: `${barPercent(item.totalSeconds, max)}%` }}
                  />
                </span>
                <span className="font-mono text-xs text-text-muted">
                  {t('row', {
                    time: formatTotal(item.totalSeconds),
                    sessions: t('sessions', { count: item.sessionsCount }),
                  })}
                </span>
              </span>
            </li>
          ))}
        </ul>
      )}
    </ChartCard>
  )
}
