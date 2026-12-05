import { z } from 'zod'

const moodSchema = z.enum(['excellent', 'motivated', 'calm', 'normal', 'frustrated', 'tired'])
const dateString = z.string().regex(/^\d{4}-\d{2}-\d{2}$/)

const daySessionSchema = z.object({
  id: z.string(),
  instrument_id: z.string(),
  instrument_name: z.string(),
  instrument_family: z.string(),
  title: z.string().nullable(),
  started_at: z.string(),
  timezone: z.string(),
  duration_seconds: z.number().int().nonnegative(),
  mood: moodSchema.nullable(),
  focus_score: z.number().int().min(1).max(5).nullable(),
})

/** Wire format of `GET /v1/dashboard` (snake_case) → camelCase view model. Anything else is an error. */
const dashboardWire = z.object({
  display_name: z.string().nullable(),
  timezone: z.string(),
  today: dateString,
  today_seconds: z.number().int().nonnegative(),
  today_sessions: z.number().int().nonnegative(),
  goal_seconds: z.number().int().positive().nullable(),
  week_start: dateString,
  week_seconds: z.number().int().nonnegative(),
  streak: z.object({
    current: z.number().int().nonnegative(),
    longest: z.number().int().nonnegative(),
    longest_end: dateString.nullable(),
    last_practice_date: dateString.nullable(),
    status: z.enum(['none', 'alive_today', 'at_risk', 'broken']),
    practiced_today: z.boolean(),
  }),
  days: z.array(
    z.object({
      date: dateString,
      sessions_count: z.number().int().nonnegative(),
      total_seconds: z.number().int().nonnegative(),
      counts_for_streak: z.boolean(),
      sessions: z.array(daySessionSchema),
    }),
  ),
  recent: z.array(
    daySessionSchema.extend({
      local_date: dateString,
      measured_seconds: z.number().int().nullable(),
      is_adjusted: z.boolean(),
    }),
  ),
  heatmap: z.object({
    start: dateString,
    end: dateString,
    cells: z.array(
      z.object({
        date: dateString,
        sessions_count: z.number().int().nonnegative(),
        seconds: z.number().int().nonnegative(),
        level: z.number().int().min(0).max(4),
      }),
    ),
  }),
  has_sessions: z.boolean(),
})

const toSession = (s: z.infer<typeof daySessionSchema>) => ({
  id: s.id,
  instrumentName: s.instrument_name,
  instrumentFamily: s.instrument_family,
  title: s.title,
  startedAt: s.started_at,
  timezone: s.timezone,
  durationSeconds: s.duration_seconds,
  mood: s.mood,
  focusScore: s.focus_score,
})

export const dashboardSchema = dashboardWire.transform((d) => ({
  displayName: d.display_name,
  timezone: d.timezone,
  today: d.today,
  todaySeconds: d.today_seconds,
  todaySessions: d.today_sessions,
  goalSeconds: d.goal_seconds,
  weekStart: d.week_start,
  weekSeconds: d.week_seconds,
  streak: {
    current: d.streak.current,
    longest: d.streak.longest,
    longestEnd: d.streak.longest_end,
    lastPracticeDate: d.streak.last_practice_date,
    status: d.streak.status,
    practicedToday: d.streak.practiced_today,
  },
  days: d.days.map((day) => ({
    date: day.date,
    sessionsCount: day.sessions_count,
    totalSeconds: day.total_seconds,
    countsForStreak: day.counts_for_streak,
    sessions: day.sessions.map(toSession),
  })),
  recent: d.recent.map((s) => ({
    ...toSession(s),
    localDate: s.local_date,
    isAdjusted: s.is_adjusted,
  })),
  heatmap: {
    start: d.heatmap.start,
    end: d.heatmap.end,
    cells: d.heatmap.cells.map((c) => ({
      date: c.date,
      sessionsCount: c.sessions_count,
      seconds: c.seconds,
      level: c.level,
    })),
  },
  hasSessions: d.has_sessions,
}))

export type Dashboard = z.output<typeof dashboardSchema>
export type DashboardSession = Dashboard['recent'][number]
export type DashboardDay = Dashboard['days'][number]
export type DaySession = DashboardDay['sessions'][number]
export type HeatmapCell = Dashboard['heatmap']['cells'][number]
