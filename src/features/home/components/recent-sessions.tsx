import { useLocale, useTranslations } from 'next-intl'
import { longDayLabel, relativeDay } from '@/lib/home/rules'
import type { DashboardSession } from '../schema'
import { SessionRow } from './session-row'

type Group = { date: string; sessions: DashboardSession[] }

function groupByDay(sessions: readonly DashboardSession[]): Group[] {
  const groups: Group[] = []
  for (const session of sessions) {
    const last = groups[groups.length - 1]
    if (last && last.date === session.localDate) last.sessions.push(session)
    else groups.push({ date: session.localDate, sessions: [session] })
  }
  return groups
}

export function RecentSessions({ sessions, today }: { sessions: readonly DashboardSession[]; today: string }) {
  const t = useTranslations('home.recent')
  const locale = useLocale()

  return (
    <section
      aria-labelledby="home-recent"
      className="rounded-card border border-border bg-surface p-4 shadow-card sm:p-5"
    >
      <h2 id="home-recent" className="text-sm font-semibold text-text-muted">
        {t('title')}
      </h2>
      {groupByDay(sessions).map((group) => {
        const relative = relativeDay(group.date, today)
        const label = relative ? t(relative) : longDayLabel(group.date, locale)
        return (
          <div key={group.date}>
            <h3 className="px-3 pt-4 pb-1 text-xs font-semibold tracking-wider text-text-muted uppercase">{label}</h3>
            <ul>
              {group.sessions.map((session) => (
                <SessionRow key={session.id} session={session} />
              ))}
            </ul>
          </div>
        )
      })}
    </section>
  )
}
