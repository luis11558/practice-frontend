import { z } from 'zod'

const moodSchema = z.enum(['excellent', 'motivated', 'calm', 'normal', 'frustrated', 'tired'])
const dateString = z.string().regex(/^\d{4}-\d{2}-\d{2}$/)
const count = z.number().int().nonnegative()

const totalsWire = z.object({
  sessions_count: count,
  total_seconds: count,
  avg_session_seconds: count,
  active_days: count,
  avg_active_day_seconds: count,
  avg_daily_seconds: count,
  best_day: z.object({ date: dateString, seconds: count }).nullable(),
  focus_avg: z.number().min(1).max(5).nullable(),
  focus_count: count,
})
const rangeTotalsWire = totalsWire.extend({ start: dateString, end: dateString })
const deltaWire = z.object({
  seconds: z.number().int(),
  seconds_pct: z.number().nullable(),
  sessions: z.number().int(),
  focus_avg: z.number().nullable(),
})
const comparisonWire = z.object({
  current: rangeTotalsWire,
  previous: rangeTotalsWire,
  previous_full: rangeTotalsWire,
  delta: deltaWire,
})

/** Wire format of `GET /v1/stats` (snake_case) → camelCase view model. Anything else is an error. */
const statsWire = z.object({
  period: z.enum(['7d', '30d', '90d', '6m', '1y', 'all', 'custom']),
  start: dateString,
  end: dateString,
  days: z.number().int().positive(),
  granularity: z.enum(['day', 'week', 'month']),
  instrument_id: z.string().nullable(),
  timezone: z.string(),
  today: dateString,
  week_starts_on: z.number().int().min(0).max(6),
  has_sessions: z.boolean(),
  totals: totalsWire,
  previous: z.object({ start: dateString, end: dateString, totals: totalsWire, delta: deltaWire }).nullable(),
  calendar: z.object({ week: comparisonWire, month: comparisonWire }),
  streak: z.object({
    current: count,
    longest: count,
    longest_end: dateString.nullable(),
    status: z.enum(['none', 'alive_today', 'at_risk', 'broken']),
  }),
  series: z.array(
    z.object({
      start: dateString,
      sessions_count: count,
      total_seconds: count,
      focus_avg: z.number().nullable(),
      focus_count: count,
      moods: z.partialRecord(moodSchema, count),
    }),
  ),
  by_instrument: z.array(
    z.object({
      instrument_id: z.string(),
      name: z.string(),
      family: z.string(),
      sessions_count: count,
      total_seconds: count,
    }),
  ),
  instruments: z.array(
    z.object({ instrument_id: z.string(), name: z.string(), family: z.string(), is_primary: z.boolean() }),
  ),
  focus: z.object({
    average: z.number().nullable(),
    count,
    previous_average: z.number().nullable(),
    delta: z.number().nullable(),
    distribution: z.array(z.object({ score: z.number().int().min(1).max(5), count })),
  }),
  mood: z.object({
    predominant: moodSchema.nullable(),
    count,
    duration_sufficient: z.boolean(),
    duration_min_sessions: z.number().int().positive(),
    distribution: z.array(z.object({ mood: moodSchema, count, avg_seconds: count.nullable() })),
  }),
  heatmap: z.object({
    start: dateString,
    end: dateString,
    days: z.array(
      z.object({ date: dateString, sessions_count: count, seconds: count, level: z.number().int().min(1).max(4) }),
    ),
  }),
})

type TotalsWire = z.infer<typeof totalsWire>
type DeltaWire = z.infer<typeof deltaWire>

const toTotals = (t: TotalsWire) => ({
  sessionsCount: t.sessions_count,
  totalSeconds: t.total_seconds,
  avgSessionSeconds: t.avg_session_seconds,
  activeDays: t.active_days,
  avgActiveDaySeconds: t.avg_active_day_seconds,
  avgDailySeconds: t.avg_daily_seconds,
  bestDay: t.best_day,
  focusAvg: t.focus_avg,
  focusCount: t.focus_count,
})
const toRangeTotals = (t: z.infer<typeof rangeTotalsWire>) => ({ ...toTotals(t), start: t.start, end: t.end })
const toDelta = (d: DeltaWire) => ({
  seconds: d.seconds,
  secondsPct: d.seconds_pct,
  sessions: d.sessions,
  focusAvg: d.focus_avg,
})
const toComparison = (c: z.infer<typeof comparisonWire>) => ({
  current: toRangeTotals(c.current),
  previous: toRangeTotals(c.previous),
  previousFull: toRangeTotals(c.previous_full),
  delta: toDelta(c.delta),
})

export const statsSchema = statsWire.transform((s) => ({
  period: s.period,
  start: s.start,
  end: s.end,
  days: s.days,
  granularity: s.granularity,
  instrumentId: s.instrument_id,
  timezone: s.timezone,
  today: s.today,
  weekStartsOn: s.week_starts_on,
  hasSessions: s.has_sessions,
  totals: toTotals(s.totals),
  previous: s.previous
    ? {
        start: s.previous.start,
        end: s.previous.end,
        totals: toTotals(s.previous.totals),
        delta: toDelta(s.previous.delta),
      }
    : null,
  calendar: { week: toComparison(s.calendar.week), month: toComparison(s.calendar.month) },
  streak: {
    current: s.streak.current,
    longest: s.streak.longest,
    longestEnd: s.streak.longest_end,
    status: s.streak.status,
  },
  series: s.series.map((p) => ({
    start: p.start,
    sessionsCount: p.sessions_count,
    totalSeconds: p.total_seconds,
    focusAvg: p.focus_avg,
    focusCount: p.focus_count,
    moods: p.moods,
  })),
  byInstrument: s.by_instrument.map((i) => ({
    instrumentId: i.instrument_id,
    name: i.name,
    family: i.family,
    sessionsCount: i.sessions_count,
    totalSeconds: i.total_seconds,
  })),
  instruments: s.instruments.map((i) => ({
    id: i.instrument_id,
    name: i.name,
    family: i.family,
    isPrimary: i.is_primary,
  })),
  focus: {
    average: s.focus.average,
    count: s.focus.count,
    previousAverage: s.focus.previous_average,
    delta: s.focus.delta,
    distribution: s.focus.distribution,
  },
  mood: {
    predominant: s.mood.predominant,
    count: s.mood.count,
    durationSufficient: s.mood.duration_sufficient,
    durationMinSessions: s.mood.duration_min_sessions,
    distribution: s.mood.distribution.map((m) => ({ mood: m.mood, count: m.count, avgSeconds: m.avg_seconds })),
  },
  heatmap: {
    start: s.heatmap.start,
    end: s.heatmap.end,
    days: s.heatmap.days.map((d) => ({
      date: d.date,
      sessionsCount: d.sessions_count,
      seconds: d.seconds,
      level: d.level,
    })),
  },
}))

export type Stats = z.output<typeof statsSchema>
export type StatsTotals = Stats['totals']
export type StatsDelta = Stats['calendar']['week']['delta']
export type SeriesPoint = Stats['series'][number]
export type Mood = z.infer<typeof moodSchema>
