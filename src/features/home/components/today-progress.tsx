import { Check } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { dayProgress, formatTotal } from '@/lib/home/rules'
import type { Dashboard } from '../schema'

/** Today's minutes against the daily goal, or against the 1-minute rule when there is no goal. */
export function TodayProgress({ data }: { data: Dashboard }) {
  const t = useTranslations('home.today')
  const { ratio, goalReached, hasGoal } = dayProgress(data.todaySeconds, data.goalSeconds)
  const practiced = data.todaySeconds > 0

  return (
    <section
      aria-labelledby="home-today"
      className="rounded-card border border-border bg-surface p-4 shadow-card sm:p-5"
    >
      <h2 id="home-today" className="text-sm font-semibold text-text-muted">
        {t('title')}
      </h2>
      <p className="mt-2 font-mono text-3xl leading-none font-semibold">{formatTotal(data.todaySeconds)}</p>
      <p className="mt-1 text-xs text-text-muted">
        {practiced ? t('sessions', { count: data.todaySessions }) : t('none')}
      </p>
      <div
        role="progressbar"
        aria-label={t('progressLabel')}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(ratio * 100)}
        className="mt-4 h-2 overflow-hidden rounded-full bg-surface-2"
      >
        <div className="h-full rounded-full bg-capri" style={{ width: `${ratio * 100}%` }} />
      </div>
      <p className="mt-3 flex items-center gap-1.5 text-sm text-text-muted">
        {goalReached ? <Check aria-hidden="true" className="size-4 text-success" /> : null}
        {hasGoal && data.goalSeconds !== null
          ? goalReached
            ? t('goalReached')
            : t('goal', { goal: formatTotal(data.goalSeconds) })
          : goalReached
            ? t('counted')
            : t('noGoalHint')}
      </p>
      <p className="mt-3 border-t border-border pt-3 text-sm">
        <span className="text-text-muted">{t('week')}: </span>
        <span className="font-mono font-semibold">{formatTotal(data.weekSeconds)}</span>
      </p>
    </section>
  )
}
