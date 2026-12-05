'use client'

import { useId, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import { Button } from '@/components/ui/button'
import { formatTotal, longDayLabel } from '@/lib/home/rules'
import { axisMax, barPercent, bucketLabel, moveIndex } from '@/lib/stats/rules'
import { cn } from '@/lib/utils'
import type { Stats } from '../schema'
import { ChartCard, DeltaText } from './chart-card'
import { formatDeltaPct } from '@/lib/stats/rules'

/** Time practiced per day, week or month (doc §11). Bars are real buttons: roving focus, arrows, tap/hover. */
export function TimeChart({ stats }: { stats: Stats }) {
  const t = useTranslations('stats.time')
  const locale = useLocale()
  const tableId = useId()
  const points = stats.series
  const max = axisMax(Math.max(0, ...points.map((point) => point.totalSeconds)))
  const [selected, setSelected] = useState<number | null>(null)
  const [roving, setRoving] = useState(Math.max(0, points.length - 1))
  const [asTable, setAsTable] = useState(false)
  const buttons = useRef<(HTMLButtonElement | null)[]>([])

  const describe = (index: number): string => {
    const point = points[index]
    if (!point) return ''
    const label =
      stats.granularity === 'week'
        ? t('week', { date: bucketLabel(point.start, 'week', locale) })
        : stats.granularity === 'month'
          ? bucketLabel(point.start, 'month', locale)
          : longDayLabel(point.start, locale)
    return t('point', {
      label,
      time: formatTotal(point.totalSeconds),
      sessions: t('sessions', { count: point.sessionsCount }),
    })
  }

  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const next = moveIndex(index, event.key, points.length, 1)
    if (next === null) return
    event.preventDefault()
    setRoving(next)
    setSelected(next)
    buttons.current[next]?.focus()
  }

  const onPointer = (event: PointerEvent<HTMLDivElement>) => {
    const rect = event.currentTarget.getBoundingClientRect()
    if (rect.width <= 0 || points.length === 0) return
    const index = Math.floor(((event.clientX - rect.left) / rect.width) * points.length)
    setSelected(Math.min(points.length - 1, Math.max(0, index)))
  }

  const pct = formatDeltaPct(stats.previous?.delta.secondsPct ?? null, locale)
  const empty = stats.totals.sessionsCount === 0
  const first = points[0]
  const middle = points[Math.floor(points.length / 2)]
  const last = points.at(-1)
  const axisLabel = (start: string | undefined) => (start ? bucketLabel(start, stats.granularity, locale) : '')

  return (
    <ChartCard
      title={t('title')}
      action={
        <Button
          type="button"
          variant="outline"
          size="default"
          aria-pressed={asTable}
          aria-controls={tableId}
          onClick={() => setAsTable((value) => !value)}
        >
          {asTable ? t('showChart') : t('showTable')}
        </Button>
      }
    >
      {empty ? <p className="mb-3 text-sm text-text-muted">{t('empty')}</p> : null}
      <div id={tableId}>
        {asTable ? (
          <div className="max-h-72 overflow-auto rounded-lg border border-border">
            <table className="w-full text-left text-sm">
              <caption className="sr-only">{t('title')}</caption>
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
                {points.map((point) => (
                  <tr key={point.start} className="border-t border-border">
                    <th scope="row" className="px-3 py-1.5 font-normal">
                      {bucketLabel(point.start, stats.granularity, locale)}
                    </th>
                    <td className="px-3 py-1.5">{point.sessionsCount}</td>
                    <td className="px-3 py-1.5 font-mono">{formatTotal(point.totalSeconds)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="grid grid-cols-[3rem_1fr] gap-x-2">
            <div aria-hidden="true" className="relative h-40 text-right text-[11px] text-text-muted">
              {[100, 50, 0].map((percent) => (
                <span key={percent} className="absolute right-0 -translate-y-1/2" style={{ top: `${100 - percent}%` }}>
                  {formatTotal((max * percent) / 100)}
                </span>
              ))}
            </div>
            <div className="relative">
              <div aria-hidden="true" className="pointer-events-none absolute inset-0">
                {[0, 50, 100].map((percent) => (
                  <div
                    key={percent}
                    className="absolute inset-x-0 border-t border-border"
                    style={{ top: `${100 - percent}%` }}
                  />
                ))}
              </div>
              <div
                role="group"
                aria-label={t('chartLabel')}
                className="relative flex h-40 touch-pan-y items-end gap-px"
                onPointerDown={onPointer}
                onPointerMove={(event) => {
                  if (event.pointerType === 'mouse') onPointer(event)
                }}
                onPointerLeave={(event) => {
                  if (event.pointerType === 'mouse') setSelected(null)
                }}
              >
                {points.map((point, index) => (
                  <button
                    key={point.start}
                    ref={(node) => {
                      buttons.current[index] = node
                    }}
                    type="button"
                    tabIndex={index === roving ? 0 : -1}
                    aria-label={describe(index)}
                    aria-pressed={selected === index}
                    onFocus={() => {
                      setRoving(index)
                      setSelected(index)
                    }}
                    onKeyDown={(event) => onKeyDown(event, index)}
                    onClick={() => setSelected(index)}
                    className="relative flex h-full min-w-0 flex-1 items-end rounded-t-[3px] outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <span
                      aria-hidden="true"
                      title={describe(index)}
                      className={cn(
                        'block w-full rounded-t-[3px] transition-colors motion-reduce:transition-none',
                        point.totalSeconds === 0 ? 'bg-surface-2' : selected === index ? 'bg-capri-dark' : 'bg-capri',
                      )}
                      style={{
                        height:
                          point.totalSeconds === 0 ? '2px' : `${Math.max(2, barPercent(point.totalSeconds, max))}%`,
                      }}
                    />
                  </button>
                ))}
              </div>
              <div aria-hidden="true" className="mt-1.5 flex justify-between text-[11px] text-text-muted">
                <span>{axisLabel(first?.start)}</span>
                <span className="hidden sm:inline">{points.length > 2 ? axisLabel(middle?.start) : ''}</span>
                <span>{points.length > 1 ? axisLabel(last?.start) : ''}</span>
              </div>
            </div>
          </div>
        )}
      </div>
      <p className="mt-3 min-h-5 text-sm text-text-muted">
        {asTable ? '' : selected !== null ? describe(selected) : t('hint')}
      </p>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-sm">
        <span className="text-text-muted">{t('average', { time: formatTotal(stats.totals.avgDailySeconds) })}</span>
        <span className="flex flex-wrap items-center gap-x-2">
          <b>{formatTotal(stats.totals.totalSeconds)}</b>
          {pct ? (
            <DeltaText value={stats.previous?.delta.secondsPct ?? null}>{t('vsPrevious', { delta: pct })}</DeltaText>
          ) : null}
        </span>
        {stats.totals.bestDay ? (
          <span className="basis-full text-text-muted">
            {t('best', {
              date: longDayLabel(stats.totals.bestDay.date, locale),
              time: formatTotal(stats.totals.bestDay.seconds),
            })}
          </span>
        ) : null}
      </div>
    </ChartCard>
  )
}
