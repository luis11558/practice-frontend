import { useLocale, useTranslations } from 'next-intl'
import { FOCUS_LEVELS } from '@/lib/practice/session'
import { bucketLabel, formatFocus, formatSigned, sharePercent } from '@/lib/stats/rules'
import type { SeriesPoint, Stats } from '../schema'
import { ChartCard, DeltaText } from './chart-card'

const WIDTH = 300
const HEIGHT = 80

/** Average focus per bucket as a line (1..5 scale). Real data points only; gaps stay gaps. */
function FocusTrend({ points, stats }: { points: readonly SeriesPoint[]; stats: Stats }) {
  const t = useTranslations('stats.focus')
  const locale = useLocale()
  const withFocus = points.filter((point) => point.focusAvg !== null)
  if (withFocus.length < 2) return <p className="text-sm text-text-muted">{t('trendNeedsMore')}</p>
  const x = (index: number) => (points.length === 1 ? WIDTH / 2 : (index / (points.length - 1)) * WIDTH)
  const y = (value: number) => HEIGHT - ((value - 1) / 4) * HEIGHT
  const coords = points.flatMap((point, index) =>
    point.focusAvg === null ? [] : [{ x: x(index), y: y(point.focusAvg), point }],
  )
  const first = withFocus[0]!
  const last = withFocus.at(-1)!
  return (
    <figure>
      <svg
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        className="h-24 w-full overflow-visible"
        preserveAspectRatio="none"
        role="img"
        aria-label={t('trendLabel', {
          from: formatFocus(first.focusAvg ?? 0, locale),
          to: formatFocus(last.focusAvg ?? 0, locale),
        })}
      >
        {[1, 3, 5].map((level) => (
          <line key={level} x1={0} x2={WIDTH} y1={y(level)} y2={y(level)} className="stroke-border" strokeWidth={1} />
        ))}
        <polyline
          points={coords.map((c) => `${c.x},${c.y}`).join(' ')}
          fill="none"
          className="stroke-capri"
          strokeWidth={2}
          strokeLinejoin="round"
          strokeLinecap="round"
          vectorEffect="non-scaling-stroke"
        />
        {coords.map((c) => (
          <circle key={c.point.start} cx={c.x} cy={c.y} r={2.5} className="fill-capri">
            <title>
              {t('trendPoint', {
                label: bucketLabel(c.point.start, stats.granularity, locale),
                value: formatFocus(c.point.focusAvg ?? 0, locale),
              })}
            </title>
          </circle>
        ))}
      </svg>
      <figcaption className="sr-only">
        <table>
          <caption>{t('trend')}</caption>
          <thead>
            <tr>
              <th scope="col">{t('tableDate')}</th>
              <th scope="col">{t('tableAverage')}</th>
            </tr>
          </thead>
          <tbody>
            {withFocus.map((point) => (
              <tr key={point.start}>
                <th scope="row">{bucketLabel(point.start, stats.granularity, locale)}</th>
                <td>{formatFocus(point.focusAvg ?? 0, locale)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </figcaption>
    </figure>
  )
}

/** Doc §11 Focus: average, distribution of levels, evolution and the change against the previous period. */
export function FocusCard({ stats }: { stats: Stats }) {
  const t = useTranslations('stats.focus')
  const tp = useTranslations('practice')
  const locale = useLocale()
  const { focus } = stats
  const maxCount = Math.max(1, ...focus.distribution.map((bucket) => bucket.count))

  return (
    <ChartCard
      title={t('title')}
      action={
        focus.average !== null ? (
          <span className="inline-flex flex-wrap items-center gap-x-2 rounded-full bg-surface-2 px-3 py-1 text-xs">
            <span>
              {t('average')} <b className="font-mono">{formatFocus(focus.average, locale)}</b> / 5
            </span>
            {focus.delta !== null ? (
              <DeltaText value={focus.delta}>{formatSigned(Math.round(focus.delta * 10) / 10, locale)}</DeltaText>
            ) : null}
          </span>
        ) : null
      }
    >
      {focus.count === 0 ? (
        <p className="text-sm text-text-muted">{t('empty')}</p>
      ) : (
        <div className="flex flex-col gap-5">
          <div>
            <h3 className="mb-2 text-xs font-semibold text-text-muted">{t('distribution')}</h3>
            <ul className="flex flex-col gap-2">
              {[...focus.distribution].reverse().map((bucket) => (
                <li
                  key={bucket.score}
                  className="grid grid-cols-[minmax(6rem,8rem)_1fr_auto] items-center gap-3 text-sm"
                >
                  <span>
                    {bucket.score}
                    {FOCUS_LEVELS.map((level) => (level === bucket.score ? ` · ${tp(`focusLevels.${level}`)}` : ''))}
                  </span>
                  <span aria-hidden="true" className="h-2.5 overflow-hidden rounded-full bg-surface-2">
                    <span
                      className="block h-full rounded-full bg-capri"
                      style={{ width: `${(bucket.count / maxCount) * 100}%` }}
                    />
                  </span>
                  <span className="font-mono text-xs text-text-muted">
                    {bucket.count} · {sharePercent(bucket.count, focus.count)}%
                  </span>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <h3 className="mb-2 text-xs font-semibold text-text-muted">{t('trend')}</h3>
            <FocusTrend points={stats.series} stats={stats} />
          </div>
        </div>
      )}
    </ChartCard>
  )
}
