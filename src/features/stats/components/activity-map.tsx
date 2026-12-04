'use client'

import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import { Button } from '@/components/ui/button'
import { cellDayLabelParts, formatTotal, longDayLabel } from '@/lib/home/rules'
import { HEAT_LEVEL_CLASS, heatGrid, moveIndex } from '@/lib/stats/rules'
import { cn } from '@/lib/utils'
import type { Stats } from '../schema'
import { ChartCard } from './chart-card'

/**
 * Yearly activity map (doc §11), GitHub style: 53 week columns x 7 weekday rows in 5 Capri levels.
 * Every day is a labelled button with roving focus (arrows: a week left/right, a day up/down); the selected
 * day's date, sessions and time are read out below. Narrow screens scroll sideways, starting at today.
 */
export function ActivityMap({ stats }: { stats: Stats }) {
  const t = useTranslations('stats.heatmap')
  const locale = useLocale()
  const tableId = useId()
  const { start, end, days } = stats.heatmap
  const grid = useMemo(() => heatGrid(start, end, locale), [start, end, locale])
  const byDate = useMemo(() => new Map(days.map((day) => [day.date, day])), [days])
  const [selected, setSelected] = useState<number | null>(null)
  const [roving, setRoving] = useState(Math.max(0, grid.cells.length - 1))
  const [asTable, setAsTable] = useState(false)
  const scroller = useRef<HTMLDivElement>(null)
  const cells = useRef<(HTMLButtonElement | null)[]>([])

  useEffect(() => {
    const node = scroller.current
    if (node) node.scrollLeft = node.scrollWidth
  }, [asTable, grid.columns])

  const describe = (date: string): string => {
    const day = byDate.get(date)
    if (!day) {
      const parts = cellDayLabelParts(date, locale)
      return t('none', { date: `${parts.weekday} ${parts.day}` })
    }
    return t('cell', {
      date: longDayLabel(date, locale),
      sessions: t('sessions', { count: day.sessionsCount }),
      time: formatTotal(day.seconds),
    })
  }

  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const next = moveIndex(index, event.key, grid.cells.length, 7)
    if (next === null) return
    event.preventDefault()
    setRoving(next)
    setSelected(next)
    cells.current[next]?.focus()
  }

  const selectedDate = selected !== null ? grid.cells[selected]?.date : undefined

  return (
    <ChartCard
      title={t('title')}
      action={
        <div className="flex items-center gap-3">
          <div aria-hidden="true" className="flex items-center gap-1.5 text-xs text-text-muted">
            {t('less')}
            {HEAT_LEVEL_CLASS.map((cls) => (
              <i key={cls} className={cn('block size-3 rounded-[3px]', cls)} />
            ))}
            {t('more')}
          </div>
          <Button
            type="button"
            variant="outline"
            aria-pressed={asTable}
            aria-controls={tableId}
            onClick={() => setAsTable((value) => !value)}
          >
            {asTable ? t('showMap') : t('showTable')}
          </Button>
        </div>
      }
    >
      <div id={tableId}>
        {asTable ? (
          <div className="max-h-72 overflow-auto rounded-lg border border-border">
            <table className="w-full text-left text-sm">
              <caption className="sr-only">{t('summary', { days: days.length })}</caption>
              <thead className="sticky top-0 bg-surface-2 text-xs text-text-muted">
                <tr>
                  <th scope="col" className="px-3 py-2">
                    {t('tableDate')}
                  </th>
                  <th scope="col" className="px-3 py-2">
                    {t('tableSessions')}
                  </th>
                  <th scope="col" className="px-3 py-2">
                    {t('tableTime')}
                  </th>
                </tr>
              </thead>
              <tbody>
                {days.length === 0 ? (
                  <tr>
                    <td colSpan={3} className="px-3 py-3 text-text-muted">
                      {t('empty')}
                    </td>
                  </tr>
                ) : (
                  [...days].reverse().map((day) => (
                    <tr key={day.date} className="border-t border-border">
                      <th scope="row" className="px-3 py-1.5 font-normal">
                        {longDayLabel(day.date, locale)}
                      </th>
                      <td className="px-3 py-1.5">{day.sessionsCount}</td>
                      <td className="px-3 py-1.5 font-mono">{formatTotal(day.seconds)}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        ) : (
          <div ref={scroller} className="overflow-x-auto pb-1">
            <div style={{ minWidth: `${grid.columns * 15}px` }}>
              <div
                aria-hidden="true"
                className="mb-1 grid gap-[3px] text-[11px] text-text-muted"
                style={{ gridTemplateColumns: `repeat(${grid.columns}, minmax(0, 1fr))` }}
              >
                {grid.months.map((month) => (
                  <span key={month.col} className="whitespace-nowrap" style={{ gridColumn: month.col + 1, gridRow: 1 }}>
                    {month.label}
                  </span>
                ))}
              </div>
              <div
                role="group"
                aria-label={t('groupLabel')}
                className="grid gap-[3px]"
                style={{
                  gridTemplateColumns: `repeat(${grid.columns}, minmax(0, 1fr))`,
                  gridTemplateRows: 'repeat(7, auto)',
                }}
              >
                {grid.cells.map((cell, index) => {
                  const day = byDate.get(cell.date)
                  return (
                    <button
                      key={cell.date}
                      ref={(node) => {
                        cells.current[index] = node
                      }}
                      type="button"
                      tabIndex={index === roving ? 0 : -1}
                      aria-label={describe(cell.date)}
                      title={describe(cell.date)}
                      onFocus={() => {
                        setRoving(index)
                        setSelected(index)
                      }}
                      onClick={() => setSelected(index)}
                      onKeyDown={(event) => onKeyDown(event, index)}
                      className={cn(
                        'aspect-square w-full rounded-[3px] outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1',
                        HEAT_LEVEL_CLASS[day?.level ?? 0],
                        cell.date === stats.today && 'outline-2 outline-offset-1 outline-text',
                        selected === index && 'ring-2 ring-text',
                      )}
                      style={{ gridColumn: cell.col + 1, gridRow: cell.row + 1 }}
                    />
                  )
                })}
              </div>
            </div>
          </div>
        )}
      </div>
      <p className="mt-3 min-h-5 text-sm text-text-muted">
        {asTable ? '' : selectedDate ? describe(selectedDate) : days.length === 0 ? t('empty') : t('hint')}
      </p>
    </ChartCard>
  )
}
