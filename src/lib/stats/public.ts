/** Shared stats of a public profile: the first row of `public_profile_stats`, or `null` when there is none. */
export type PublicStats = {
  totalSeconds: number
  sessionsCount: number
  activeDays: number
  last30Seconds: number
  last30Sessions: number
  last30ActiveDays: number
  currentStreak: number
  longestStreak: number
}

const FIELDS = {
  totalSeconds: 'total_seconds',
  sessionsCount: 'sessions_count',
  activeDays: 'active_days',
  last30Seconds: 'last30_seconds',
  last30Sessions: 'last30_sessions',
  last30ActiveDays: 'last30_active_days',
  currentStreak: 'current_streak',
  longestStreak: 'longest_streak',
} as const satisfies Record<keyof PublicStats, string>

/**
 * Whether the person is private, unknown or unreadable is deliberately indistinguishable: all of them are `null`.
 * Only the eight numeric aggregates are read, so nothing else the database might add can reach the page.
 * (PostgREST returns `bigint` as a number; a string of digits is accepted too.)
 */
export function parsePublicStats(rows: unknown): PublicStats | null {
  if (!Array.isArray(rows)) return null
  const row: unknown = rows[0]
  if (typeof row !== 'object' || row === null) return null
  const record = row as Record<string, unknown>
  const out: Partial<PublicStats> = {}
  for (const [key, column] of Object.entries(FIELDS) as [keyof PublicStats, string][]) {
    const raw = record[column]
    const value = typeof raw === 'string' && /^\d{1,15}$/.test(raw) ? Number(raw) : raw
    if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0) return null
    out[key] = value
  }
  return out as PublicStats
}
