import { useLocale, useTranslations } from 'next-intl'
import { cellDayLabelParts, formatTotal, longDayLabel } from '@/lib/home/rules'
import { cn } from '@/lib/utils'
import type { HeatmapCell } from '../schema'

const LEVEL_CLASS = ['bg-surface-2', 'bg-capri-100', 'bg-capri-300', 'bg-capri', 'bg-capri-dark'] as const

/**
 * 12-week activity grid: one column per week, one row per weekday (weeks start on the user's week start, the
 * server aligns the first cell). The grid is decorative (`aria-hidden`); the same facts are in a real table for
 * assistive technology (only the days with practice, plus a summary), and each cell has a hover title.
 */
export function ActivityHeatmap({ cells, today }: { cells: readonly HeatmapCell[]; today: string }) {
  const t = useTranslations('home.heatmap')
  const locale = useLocale()
  const active = cells.filter((cell) => cell.sessionsCount > 0 || cell.seconds > 0)

  return (
    <div>
      <p className="text-xs font-semibold text-text-muted">{t('title')}</p>
      <div aria-hidden="true" className="mt-2 grid auto-cols-fr grid-flow-col grid-rows-7 gap-1">
        {cells.map((cell) => {
          const { weekday, day } = cellDayLabelParts(cell.date, locale)
          const label = `${weekday} ${day}`
          return (
            <i
              key={cell.date}
              title={
                cell.level === 0
                  ? t('cellNone', { date: label })
                  : t('cell', { date: label, time: formatTotal(cell.seconds) })
              }
              className={cn(
                'block aspect-square w-full max-w-5 min-w-3 rounded-[4px]',
                LEVEL_CLASS[cell.level] ?? LEVEL_CLASS[0],
                cell.date === today && 'outline-2 outline-offset-1 outline-text',
              )}
            />
          )
        })}
      </div>
      <div aria-hidden="true" className="mt-2 flex items-center gap-1.5 text-xs text-text-muted">
        {t('less')}
        {LEVEL_CLASS.map((cls) => (
          <i key={cls} className={cn('block size-3 rounded-[3px]', cls)} />
        ))}
        {t('more')}
      </div>
      <table className="sr-only">
        <caption>{t('summary', { days: active.length })}</caption>
        {active.length > 0 ? (
          <>
            <thead>
              <tr>
                <th scope="col">{t('tableDate')}</th>
                <th scope="col">{t('tableSessions')}</th>
                <th scope="col">{t('tableTime')}</th>
              </tr>
            </thead>
            <tbody>
              {active.map((cell) => (
                <tr key={cell.date}>
                  <th scope="row">{longDayLabel(cell.date, locale)}</th>
                  <td>{cell.sessionsCount}</td>
                  <td>{formatTotal(cell.seconds)}</td>
                </tr>
              ))}
            </tbody>
          </>
        ) : null}
      </table>
    </div>
  )
}
