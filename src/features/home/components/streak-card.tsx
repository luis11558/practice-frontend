import { Flame } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { streakCopyKey, streakProgress } from '@/lib/home/rules'
import type { Dashboard } from '../schema'
import { ActivityHeatmap } from './activity-heatmap'

/** Current streak + record (doc §7) with the 12-week mini heatmap. Flame in Capri; never relies on colour alone. */
export function StreakCard({ data }: { data: Dashboard }) {
  const t = useTranslations('home.streak')
  const { streak } = data
  const progress = streakProgress(streak.current, streak.longest)
  const record = Math.max(streak.longest, streak.current)

  return (
    <section
      aria-labelledby="home-streak"
      className="rounded-card border border-border bg-surface p-4 shadow-card sm:p-5"
    >
      <h2 id="home-streak" className="sr-only">
        {t('title')}
      </h2>
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Flame
            aria-hidden="true"
            className={streak.current > 0 ? 'size-9 fill-capri text-capri' : 'size-9 text-text-muted'}
          />
          <div>
            <p className="font-mono text-3xl leading-none font-semibold">{streak.current}</p>
            <p className="mt-1 text-xs text-text-muted">{t('current')}</p>
          </div>
        </div>
        <p className="rounded-full bg-surface-2 px-3 py-1.5 text-xs font-semibold">
          {t('record', { days: t('days', { count: record }) })}
        </p>
      </div>
      <div
        role="progressbar"
        aria-label={t('progressLabel')}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(progress * 100)}
        aria-valuetext={t('progressText', { current: streak.current, record })}
        className="mt-4 h-2 overflow-hidden rounded-full bg-surface-2"
      >
        <div className="h-full rounded-full bg-capri" style={{ width: `${progress * 100}%` }} />
      </div>
      <p className="mt-3 text-sm text-text-muted">{t(`copy.${streakCopyKey(streak)}`)}</p>
      <div className="mt-4">
        <ActivityHeatmap cells={data.heatmap.cells} today={data.today} />
      </div>
    </section>
  )
}
