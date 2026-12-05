import { describe, expect, it } from 'vitest'
import { parsePublicStats } from './public'

const row = {
  total_seconds: 3000,
  sessions_count: 4,
  active_days: 4,
  last30_seconds: 1800,
  last30_sessions: 3,
  last30_active_days: 3,
  current_streak: 3,
  longest_streak: 3,
}

describe('parsePublicStats', () => {
  it('maps the eight aggregates', () => {
    expect(parsePublicStats([row])).toEqual({
      totalSeconds: 3000,
      sessionsCount: 4,
      activeDays: 4,
      last30Seconds: 1800,
      last30Sessions: 3,
      last30ActiveDays: 3,
      currentStreak: 3,
      longestStreak: 3,
    })
  })

  it('accepts bigint columns serialised as digit strings', () => {
    expect(parsePublicStats([{ ...row, total_seconds: '3000' }])?.totalSeconds).toBe(3000)
  })

  it('is null for no rows (private, unknown and hidden look the same) or malformed data', () => {
    expect(parsePublicStats([])).toBeNull()
    expect(parsePublicStats(null)).toBeNull()
    expect(parsePublicStats('x')).toBeNull()
    expect(parsePublicStats([null])).toBeNull()
    expect(parsePublicStats([{ ...row, total_seconds: -1 }])).toBeNull()
    expect(parsePublicStats([{ ...row, sessions_count: 1.5 }])).toBeNull()
    expect(parsePublicStats([{ ...row, current_streak: 'abc' }])).toBeNull()
    const incomplete: Record<string, number> = { ...row }
    delete incomplete.longest_streak
    expect(parsePublicStats([incomplete])).toBeNull()
  })

  it('never passes through extra columns such as notes, mood or timezone', () => {
    const parsed = parsePublicStats([{ ...row, notes: 'secret', mood: 'calm', timezone: 'UTC' }])
    expect(Object.keys(parsed ?? {}).sort()).toEqual(
      [
        'activeDays',
        'currentStreak',
        'last30ActiveDays',
        'last30Seconds',
        'last30Sessions',
        'longestStreak',
        'sessionsCount',
        'totalSeconds',
      ].sort(),
    )
  })
})
