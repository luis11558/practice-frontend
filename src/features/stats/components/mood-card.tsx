import { useLocale, useTranslations } from 'next-intl'
import type { CSSProperties } from 'react'
import { MoodFace } from '@/features/practice/components/mood-face'
import { formatTotal } from '@/lib/home/rules'
import { bucketLabel, sharePercent } from '@/lib/stats/rules'
import type { Mood, Stats } from '../schema'
import { ChartCard } from './chart-card'

const MOODS: readonly Mood[] = ['excellent', 'motivated', 'calm', 'normal', 'frustrated', 'tired']

const colorOf = (mood: Mood) => ({ '--c': `var(--mood-${mood})` }) as CSSProperties

function Evolution({ stats }: { stats: Stats }) {
  const t = useTranslations('stats.mood')
  const tp = useTranslations('practice.moods')
  const locale = useLocale()
  const rows = stats.series
    .map((point) => ({ point, total: MOODS.reduce((sum, mood) => sum + (point.moods[mood] ?? 0), 0) }))
    .filter((row) => row.total > 0)
  if (rows.length < 2) return <p className="text-sm text-text-muted">{t('evolutionNeedsMore')}</p>
  const tallest = Math.max(...rows.map((row) => row.total))
  return (
    <figure>
      <div aria-hidden="true" className="flex h-24 items-end gap-px">
        {stats.series.map((point) => {
          const total = MOODS.reduce((sum, mood) => sum + (point.moods[mood] ?? 0), 0)
          return (
            <div
              key={point.start}
              className="flex min-w-0 flex-1 flex-col-reverse overflow-hidden rounded-t-[3px]"
              style={{ height: total === 0 ? 0 : `${(total / tallest) * 100}%` }}
            >
              {MOODS.map((mood) =>
                point.moods[mood] ? (
                  <span
                    key={mood}
                    className="block bg-(--c)"
                    style={{ ...colorOf(mood), flexGrow: point.moods[mood] }}
                    title={`${bucketLabel(point.start, stats.granularity, locale)} · ${tp(mood)}: ${point.moods[mood]}`}
                  />
                ) : null,
              )}
            </div>
          )
        })}
      </div>
      <figcaption className="sr-only">
        <table>
          <caption>{t('evolution')}</caption>
          <thead>
            <tr>
              <th scope="col">{t('tableDate')}</th>
              {MOODS.map((mood) => (
                <th key={mood} scope="col">
                  {tp(mood)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map(({ point }) => (
              <tr key={point.start}>
                <th scope="row">{bucketLabel(point.start, stats.granularity, locale)}</th>
                {MOODS.map((mood) => (
                  <td key={mood}>{point.moods[mood] ?? 0}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </figcaption>
    </figure>
  )
}

/** Doc §11 Mood: predominant, distribution, evolution and mood vs duration (only with enough data). */
export function MoodCard({ stats }: { stats: Stats }) {
  const t = useTranslations('stats.mood')
  const tp = useTranslations('practice.moods')
  const { mood } = stats

  return (
    <ChartCard
      title={t('title')}
      action={
        mood.predominant ? (
          <span
            className="inline-flex items-center gap-1.5 rounded-full bg-surface-2 py-1 pr-3 pl-1.5 text-xs"
            style={colorOf(mood.predominant)}
          >
            <MoodFace mood={mood.predominant} className="size-5 text-(--c)" />
            {t('predominant', { mood: tp(mood.predominant) })}
          </span>
        ) : null
      }
    >
      {mood.count === 0 ? (
        <p className="text-sm text-text-muted">{t('empty')}</p>
      ) : (
        <div className="flex flex-col gap-5">
          <div>
            <h3 className="mb-2 text-xs font-semibold text-text-muted">{t('distribution')}</h3>
            <div aria-hidden="true" className="flex h-3.5 overflow-hidden rounded-full bg-surface-2">
              {mood.distribution.map((bucket) =>
                bucket.count > 0 ? (
                  <span
                    key={bucket.mood}
                    className="block bg-(--c)"
                    style={{ ...colorOf(bucket.mood), width: `${(bucket.count / mood.count) * 100}%` }}
                  />
                ) : null,
              )}
            </div>
            <ul className="mt-3 grid grid-cols-1 gap-x-4 gap-y-2 text-sm sm:grid-cols-2">
              {mood.distribution.map((bucket) => (
                <li key={bucket.mood} className="flex items-center gap-2" style={colorOf(bucket.mood)}>
                  <MoodFace mood={bucket.mood} className="size-5 shrink-0 text-(--c)" />
                  <span>{tp(bucket.mood)}</span>
                  <span className="ml-auto font-mono text-xs text-text-muted">
                    {bucket.count} · {sharePercent(bucket.count, mood.count)}%
                  </span>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <h3 className="mb-2 text-xs font-semibold text-text-muted">{t('evolution')}</h3>
            <Evolution stats={stats} />
          </div>
          <div>
            <h3 className="mb-2 text-xs font-semibold text-text-muted">{t('relation')}</h3>
            {mood.durationSufficient ? (
              <ul className="flex flex-col gap-1.5 text-sm">
                {mood.distribution
                  .filter((bucket) => bucket.avgSeconds !== null)
                  .map((bucket) => (
                    <li key={bucket.mood}>
                      {t('relationRow', { mood: tp(bucket.mood), time: formatTotal(bucket.avgSeconds ?? 0) })}
                    </li>
                  ))}
              </ul>
            ) : (
              <p className="text-sm text-text-muted">
                {t('relationNeedsMore', { min: mood.durationMinSessions, count: mood.count })}
              </p>
            )}
          </div>
        </div>
      )}
    </ChartCard>
  )
}
