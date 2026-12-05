'use client'

import { useId, useState, type CSSProperties } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import { cellDayLabelParts, defaultSelectedDay, formatTotal, longDayLabel } from '@/lib/home/rules'
import { cn } from '@/lib/utils'
import type { DashboardDay } from '../schema'
import { SessionRow } from './session-row'

const MAX_PIPS = 6

/** Last 5 calendar days (doc §7). Selecting a day opens its sessions inline below the strip. */
export function WeekStrip({ days, today }: { days: readonly DashboardDay[]; today: string }) {
  const t = useTranslations('home.strip')
  const locale = useLocale()
  const detailId = useId()
  // `undefined` = the user has not chosen: the most recent day with practice is open. `null` = all closed.
  const [choice, setChoice] = useState<string | null | undefined>(undefined)
  const selected = choice === undefined ? defaultSelectedDay(days) : choice
  const selectedDay = days.find((day) => day.date === selected) ?? null

  return (
    <section
      aria-labelledby="home-strip"
      className="rounded-card border border-border bg-surface p-4 shadow-card sm:p-5"
    >
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="home-strip" className="text-sm font-semibold text-text-muted">
          {t('title')}
        </h2>
        <p className="hidden text-xs text-text-muted sm:block">{t('hint')}</p>
      </div>
      <ul className="mt-3 grid grid-cols-5 gap-1.5 sm:gap-2">
        {days.map((day) => {
          const parts = cellDayLabelParts(day.date, locale)
          const active = day.sessionsCount > 0
          const isToday = day.date === today
          const open = selected === day.date
          const sessionsText = active ? t('sessions', { count: day.sessionsCount }) : t('noPractice')
          return (
            <li key={day.date}>
              <button
                type="button"
                aria-expanded={open}
                aria-controls={detailId}
                aria-label={t('dayLabel', {
                  date: isToday ? t('today') : longDayLabel(day.date, locale),
                  sessions: sessionsText,
                  time: formatTotal(day.totalSeconds),
                })}
                onClick={() => setChoice(open ? null : day.date)}
                className={cn(
                  'flex min-h-24 w-full flex-col rounded-[10px] border p-2 text-left transition-shadow motion-reduce:transition-none sm:p-3',
                  active ? 'border-capri bg-capri-50' : 'border-border bg-surface',
                  isToday && 'border-dashed',
                  open && 'shadow-[0_0_0_2px_var(--capri)]',
                )}
              >
                <span className="flex flex-wrap justify-between gap-x-1 text-xs text-text-muted">
                  <span className="font-semibold capitalize">{isToday ? t('today') : parts.weekday}</span>
                  <span>{parts.day}</span>
                </span>
                <span className="mt-2 font-mono text-sm font-semibold sm:text-base">
                  {active ? formatTotal(day.totalSeconds) : '—'}
                </span>
                <span className="mt-auto flex min-h-2.5 flex-wrap gap-1 pt-2" aria-hidden="true">
                  {day.sessions.slice(0, MAX_PIPS).map((session) => (
                    <i
                      key={session.id}
                      className="block size-2.5 rounded-[3px] bg-(--c)"
                      style={{ '--c': `var(--mood-${session.mood ?? 'excellent'})` } as CSSProperties}
                    />
                  ))}
                </span>
              </button>
            </li>
          )
        })}
      </ul>
      <div id={detailId} className="mt-3 border-t border-border pt-3">
        {selectedDay ? (
          <>
            <h3 className="text-sm font-semibold">
              {t('detailTitle', {
                date: longDayLabel(selectedDay.date, locale),
                sessions:
                  selectedDay.sessionsCount > 0 ? t('sessions', { count: selectedDay.sessionsCount }) : t('noPractice'),
                time: formatTotal(selectedDay.totalSeconds),
              })}
            </h3>
            {selectedDay.sessions.length > 0 ? (
              <ul className="mt-1">
                {selectedDay.sessions.map((session) => (
                  <SessionRow key={session.id} session={session} />
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-sm text-text-muted">{t('emptyDay')}</p>
            )}
            {selectedDay.sessionsCount > 0 && !selectedDay.countsForStreak ? (
              <p className="mt-2 text-xs text-text-muted">{t('belowMinute')}</p>
            ) : null}
          </>
        ) : (
          <p className="text-sm text-text-muted">{t('hint')}</p>
        )}
      </div>
    </section>
  )
}
