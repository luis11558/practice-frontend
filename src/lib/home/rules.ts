/** Pure presentation rules for Home. The server owns the numbers; this only formats and classifies them. */

/** Compact total: `45 s`, `1 min`, `45 min`, `1 h`, `1 h 10 min`. A zero total reads `0 min`. */
export function formatTotal(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds))
  if (safe === 0) return '0 min'
  if (safe < 60) return `${safe} s`
  const hours = Math.floor(safe / 3600)
  const minutes = Math.floor((safe % 3600) / 60)
  if (hours === 0) return `${minutes} min`
  return minutes === 0 ? `${hours} h` : `${hours} h ${String(minutes).padStart(2, '0')} min`
}

/** `YYYY-MM-DD` is a calendar day, not an instant: it is read as that day in UTC so no viewer zone can shift it. */
export function parseLocalDate(value: string): Date {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
  if (!match) throw new Error(`invalid local date: ${value}`)
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])]
  const date = new Date(Date.UTC(year, month - 1, day))
  if (date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) throw new Error(`invalid local date: ${value}`)
  return date
}

export function cellDayLabelParts(value: string, locale: string): { weekday: string; day: string } {
  const date = parseLocalDate(value)
  const weekday = new Intl.DateTimeFormat(locale, { weekday: 'short', timeZone: 'UTC' }).format(date)
  const day = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(date)
  return { weekday: weekday.replace(/\.$/, ''), day: day.replace(/\./g, '') }
}

export function longDayLabel(value: string, locale: string): string {
  return new Intl.DateTimeFormat(locale, { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }).format(
    parseLocalDate(value),
  )
}

function safeZone(timeZone: string): string {
  try {
    new Intl.DateTimeFormat('en', { timeZone })
    return timeZone
  } catch {
    return 'UTC'
  }
}

/** Wall-clock time of an instant in a given IANA zone (the session's own zone, so it matches its day). */
export function formatClockInZone(iso: string, timeZone: string, locale: string): string {
  return new Intl.DateTimeFormat(locale, { hour: 'numeric', minute: '2-digit', timeZone: safeZone(timeZone) }).format(
    new Date(iso),
  )
}

export function hourInZone(now: Date, timeZone: string): number {
  const hour = new Intl.DateTimeFormat('en', { hour: 'numeric', hourCycle: 'h23', timeZone: safeZone(timeZone) })
    .formatToParts(now)
    .find((part) => part.type === 'hour')?.value
  return Number(hour ?? 0)
}

export type GreetingPeriod = 'morning' | 'afternoon' | 'evening'

export function greetingPeriod(hour: number): GreetingPeriod {
  if (hour >= 5 && hour < 12) return 'morning'
  if (hour >= 12 && hour < 19) return 'afternoon'
  return 'evening'
}

export type StreakStatus = 'none' | 'alive_today' | 'at_risk' | 'broken'
export type StreakCopyKey = 'none' | 'done' | 'atRisk' | 'broken'

export function streakCopyKey({ status }: { status: StreakStatus; practicedToday: boolean }): StreakCopyKey {
  if (status === 'alive_today') return 'done'
  if (status === 'at_risk') return 'atRisk'
  return status
}

/** Share of the record the current streak has reached (0..1). */
export function streakProgress(current: number, longest: number): number {
  const best = Math.max(longest, current)
  if (best <= 0 || current <= 0) return 0
  return Math.min(1, current / best)
}

export const STREAK_MIN_SECONDS = 60

/** With a daily goal the bar tracks it; without one it tracks the 1-minute rule that makes the day count. */
export function dayProgress(
  todaySeconds: number,
  goalSeconds: number | null,
): { ratio: number; goalReached: boolean; hasGoal: boolean } {
  const hasGoal = goalSeconds !== null && goalSeconds > 0
  const target = hasGoal ? goalSeconds : STREAK_MIN_SECONDS
  const ratio = Math.min(1, Math.max(0, todaySeconds) / target)
  return { ratio, goalReached: ratio >= 1, hasGoal }
}

/** The most recent day of the strip that has practice (opened by default), or none. */
export function defaultSelectedDay(days: readonly { date: string; sessionsCount: number }[]): string | null {
  for (let index = days.length - 1; index >= 0; index -= 1) {
    const day = days[index]
    if (day && day.sessionsCount > 0) return day.date
  }
  return null
}

/** `today` / `yesterday` for headings of the recent list; any other day keeps its date. */
export function relativeDay(date: string, today: string): 'today' | 'yesterday' | null {
  if (date === today) return 'today'
  const yesterday = new Date(parseLocalDate(today).getTime() - 86_400_000).toISOString().slice(0, 10)
  return date === yesterday ? 'yesterday' : null
}
