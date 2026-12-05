/** Pure presentation rules for Stats. The server owns every number; this only formats and lays them out. */
import { parseLocalDate } from '@/lib/home/rules'

export const PERIODS = ['7d', '30d', '90d', '6m', '1y', 'all', 'custom'] as const
export type Period = (typeof PERIODS)[number]
export type Granularity = 'day' | 'week' | 'month'

export const DEFAULT_PERIOD: Period = '30d'
export const MAX_RANGE_DAYS = 3660
const MIN_DATE = '2000-01-01'
const DAY_MS = 86_400_000

export type StatsFilters = { period: Period; from: string | null; to: string | null; instrumentId: string | null }

/** Query string of `GET /v1/stats`: `from`/`to` only travel with `custom`. */
export function statsQueryParams(filters: StatsFilters): Record<string, string> {
  const params: Record<string, string> = { period: filters.period }
  if (filters.period === 'custom' && filters.from && filters.to) {
    params.from = filters.from
    params.to = filters.to
  }
  if (filters.instrumentId) params.instrument_id = filters.instrumentId
  return params
}

export type CustomRangeError = 'incomplete' | 'order' | 'future' | 'tooLong'

/** Same limits as the API (it stays the authority): complete, ordered, not in the future, <= 3660 days. */
export function customRangeError(from: string, to: string, today: string): CustomRangeError | null {
  if (!from || !to) return 'incomplete'
  if (from > to) return 'order'
  if (to > today) return 'future'
  if (from < MIN_DATE) return 'tooLong'
  const days = Math.round((parseLocalDate(to).getTime() - parseLocalDate(from).getTime()) / DAY_MS) + 1
  return days > MAX_RANGE_DAYS ? 'tooLong' : null
}

const AXIS_STEPS = [900, 1800, 2700, 3600, 5400, 7200, 10_800, 14_400, 21_600, 28_800, 36_000, 43_200, 64_800, 86_400]

/** Smallest readable axis maximum (in seconds) that fits `maxSeconds`. */
export function axisMax(maxSeconds: number): number {
  for (const step of AXIS_STEPS) if (maxSeconds <= step) return step
  return Math.ceil(maxSeconds / 86_400) * 86_400
}

export function barPercent(value: number, max: number): number {
  if (max <= 0 || value <= 0) return 0
  return Math.min(100, (value / max) * 100)
}

export function formatDeltaPct(pct: number | null, locale: string): string | null {
  if (pct === null) return null
  return new Intl.NumberFormat(locale, {
    style: 'percent',
    maximumFractionDigits: 1,
    signDisplay: 'exceptZero',
  })
    .format(pct / 100)
    .replace(/\s/g, '')
    .replace('−', '-')
}

/** `+3`, `-2`, `0`: a signed whole number (ASCII minus so it reads the same everywhere). */
export function formatSigned(value: number, locale: string): string {
  return new Intl.NumberFormat(locale, { signDisplay: 'exceptZero' }).format(value).replace('−', '-')
}

export type DeltaTone = 'up' | 'down' | 'flat'

export function deltaTone(value: number | null): DeltaTone {
  if (value === null || value === 0) return 'flat'
  return value > 0 ? 'up' : 'down'
}

export function bucketLabel(start: string, granularity: Granularity, locale: string): string {
  const date = parseLocalDate(start)
  const options: Intl.DateTimeFormatOptions =
    granularity === 'month'
      ? { month: 'short', year: 'numeric', timeZone: 'UTC' }
      : { day: 'numeric', month: 'short', timeZone: 'UTC' }
  return new Intl.DateTimeFormat(locale, options).format(date).replace(/\./g, '')
}

export function formatFocus(value: number, locale: string): string {
  return new Intl.NumberFormat(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(value)
}

export function sharePercent(count: number, total: number): number {
  return total > 0 ? Math.round((count / total) * 100) : 0
}

export const HEAT_LEVEL_CLASS = ['bg-surface-2', 'bg-capri-100', 'bg-capri-300', 'bg-capri', 'bg-capri-dark'] as const

export type HeatGrid = {
  cells: { date: string; col: number; row: number }[]
  columns: number
  months: { col: number; label: string }[]
}

/** Column-major grid (one column per week, 7 rows). `start` is aligned to the user's week start by the API. */
export function heatGrid(start: string, end: string, locale: string): HeatGrid {
  const first = parseLocalDate(start).getTime()
  const total = Math.round((parseLocalDate(end).getTime() - first) / DAY_MS) + 1
  const cells = Array.from({ length: Math.max(0, total) }, (_, index) => ({
    date: new Date(first + index * DAY_MS).toISOString().slice(0, 10),
    col: Math.floor(index / 7),
    row: index % 7,
  }))
  const monthFormat = new Intl.DateTimeFormat(locale, { month: 'short', timeZone: 'UTC' })
  const months: HeatGrid['months'] = []
  let previous = -1
  for (let col = 0; col * 7 < cells.length; col += 1) {
    const monthIndex = parseLocalDate(cells[col * 7]!.date).getUTCMonth()
    if (monthIndex !== previous) {
      months.push({ col, label: monthFormat.format(parseLocalDate(cells[col * 7]!.date)).replace(/\./g, '') })
      previous = monthIndex
    }
  }
  return { cells, columns: Math.ceil(cells.length / 7), months }
}

/**
 * Arrow-key navigation for roving tabindex. `rows` = 7 for the heatmap (left/right move a week, up/down a day)
 * and 1 for a single-row chart (left/right move one point). Returns `null` for keys that do not navigate.
 * Home/End jump to the first/last day.
 */
export function moveIndex(index: number, key: string, length: number, rows: number): number | null {
  const last = length - 1
  // Past an edge the focus stays where it is (it never jumps to another row or week).
  const clamp = (value: number) => (value >= 0 && value <= last ? value : index)
  switch (key) {
    case 'ArrowRight':
      return clamp(index + rows)
    case 'ArrowLeft':
      return clamp(index - rows)
    case 'ArrowDown':
      return rows === 1 ? null : clamp(index + 1)
    case 'ArrowUp':
      return rows === 1 ? null : clamp(index - 1)
    case 'Home':
      return 0
    case 'End':
      return last
    default:
      return null
  }
}
