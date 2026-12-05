import { useLocale, useTranslations } from 'next-intl'
import type { CSSProperties } from 'react'
import { MoodFace } from '@/features/practice/components/mood-face'
import { formatClockInZone, formatTotal } from '@/lib/home/rules'
import { FOCUS_LEVELS } from '@/lib/practice/session'
import type { DaySession } from '../schema'

/** One practice: clock (in its own zone), title/instrument, mood, focus dots and the saved duration. */
export function SessionRow({ session }: { session: DaySession & { isAdjusted?: boolean } }) {
  const t = useTranslations('home.recent')
  const tp = useTranslations('practice')
  const locale = useLocale()
  const title = session.title ?? session.instrumentName
  const mood = session.mood
  const focus = FOCUS_LEVELS.find((level) => level === session.focusScore) ?? null

  return (
    <li className="grid grid-cols-[3.75rem_1fr_auto] items-center gap-3 rounded-lg px-3 py-2.5">
      <span className="font-mono text-sm text-text-muted">
        {formatClockInZone(session.startedAt, session.timezone, locale)}
      </span>
      <span className="min-w-0">
        <span className="block truncate text-sm font-semibold">{title}</span>
        <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-text-muted">
          {session.title ? <span>{session.instrumentName}</span> : null}
          {mood ? (
            <span
              className="inline-flex items-center gap-1 rounded-full bg-surface-2 py-0.5 pr-2 pl-1 text-text"
              style={{ '--c': `var(--mood-${mood})` } as CSSProperties}
            >
              <MoodFace mood={mood} className="size-4 text-(--c)" />
              {tp(`moods.${mood}`)}
            </span>
          ) : null}
          {focus ? (
            <span
              role="img"
              aria-label={t('focus', { level: focus, label: tp(`focusLevels.${focus}`) })}
              className="inline-flex items-center gap-0.5"
            >
              {[1, 2, 3, 4, 5].map((dot) => (
                <i
                  key={dot}
                  aria-hidden="true"
                  className={`block size-1.5 rounded-full ${dot <= focus ? 'bg-capri' : 'bg-border'}`}
                />
              ))}
            </span>
          ) : null}
        </span>
      </span>
      <span className="text-right">
        <span className="block font-mono text-sm font-semibold">{formatTotal(session.durationSeconds)}</span>
        {session.isAdjusted ? <span className="text-xs text-text-muted">{t('adjusted')}</span> : null}
      </span>
    </li>
  )
}
