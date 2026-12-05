import { describe, expect, it } from 'vitest'
import {
  cellDayLabelParts,
  defaultSelectedDay,
  dayProgress,
  formatClockInZone,
  formatTotal,
  greetingPeriod,
  hourInZone,
  parseLocalDate,
  relativeDay,
  streakCopyKey,
  streakProgress,
} from './rules'

describe('formatTotal', () => {
  it.each([
    [0, '0 min'],
    [45, '45 s'],
    [60, '1 min'],
    [119, '1 min'],
    [45 * 60, '45 min'],
    [3600, '1 h'],
    [4200, '1 h 10 min'],
    [7 * 3600 + 5 * 60, '7 h 05 min'],
  ])('%i s -> %s', (seconds, expected) => {
    expect(formatTotal(seconds)).toBe(expected)
  })
})

describe('local dates are calendar days, never shifted by the viewer timezone', () => {
  it('parses YYYY-MM-DD as that day in UTC and rejects anything else', () => {
    expect(parseLocalDate('2026-12-04').toISOString()).toBe('2026-12-04T00:00:00.000Z')
    expect(() => parseLocalDate('2026-12-04T10:00:00Z')).toThrow()
    expect(() => parseLocalDate('2026-13-40')).toThrow()
  })

  it('formats weekday and day in both languages', () => {
    expect(cellDayLabelParts('2026-12-04', 'es')).toEqual({ weekday: 'vie', day: '4 dic' })
    expect(cellDayLabelParts('2026-12-04', 'en')).toEqual({ weekday: 'Fri', day: 'Dec 4' })
  })
})

describe('time in the practice timezone', () => {
  it('shows the session clock in its own timezone', () => {
    const iso = '2026-03-10T03:30:00Z'
    expect(formatClockInZone(iso, 'America/New_York', 'en')).toBe('11:30 PM')
    expect(formatClockInZone(iso, 'Asia/Tokyo', 'es')).toBe('12:30')
  })

  it('falls back to UTC for an unknown timezone instead of throwing', () => {
    expect(formatClockInZone('2026-03-10T03:30:00Z', 'Mars/Base', 'es')).toBe('3:30')
  })

  it('reads the hour in the user timezone, including far-from-UTC zones', () => {
    const now = new Date('2026-03-10T03:30:00Z')
    expect(hourInZone(now, 'America/New_York')).toBe(23)
    expect(hourInZone(now, 'Pacific/Kiritimati')).toBe(17)
    expect(hourInZone(now, 'Mars/Base')).toBe(3)
  })
})

describe('greeting', () => {
  it.each([
    [4, 'evening'],
    [5, 'morning'],
    [11, 'morning'],
    [12, 'afternoon'],
    [18, 'afternoon'],
    [19, 'evening'],
    [23, 'evening'],
    [0, 'evening'],
  ])('%i h is %s', (hour, expected) => {
    expect(greetingPeriod(hour)).toBe(expected)
  })
})

describe('streak copy and progress', () => {
  it.each([
    [{ status: 'none', practicedToday: false }, 'none'],
    [{ status: 'alive_today', practicedToday: true }, 'done'],
    [{ status: 'at_risk', practicedToday: false }, 'atRisk'],
    [{ status: 'broken', practicedToday: false }, 'broken'],
    [{ status: 'alive_today', practicedToday: false }, 'done'],
  ] as const)('%j -> %s', (input, expected) => {
    expect(streakCopyKey(input)).toBe(expected)
  })

  it('progress is current / record, clamped, and 0 when there is no record', () => {
    expect(streakProgress(0, 0)).toBe(0)
    expect(streakProgress(5, 10)).toBe(0.5)
    expect(streakProgress(12, 10)).toBe(1)
    expect(streakProgress(-1, 10)).toBe(0)
  })

  it('today progress follows the daily goal, else is only "done" at 1 minute', () => {
    expect(dayProgress(1800, 3600)).toEqual({ ratio: 0.5, goalReached: false, hasGoal: true })
    expect(dayProgress(4000, 3600)).toEqual({ ratio: 1, goalReached: true, hasGoal: true })
    expect(dayProgress(30, null)).toEqual({ ratio: 0.5, goalReached: false, hasGoal: false })
    expect(dayProgress(60, null)).toEqual({ ratio: 1, goalReached: true, hasGoal: false })
    expect(dayProgress(0, 0)).toEqual({ ratio: 0, goalReached: false, hasGoal: false })
  })
})

describe('defaultSelectedDay', () => {
  const day = (date: string, sessions: number) => ({ date, sessionsCount: sessions })
  it('opens the most recent day with practice, none for an empty week', () => {
    expect(defaultSelectedDay([day('a', 1), day('b', 0), day('c', 2), day('d', 0)])).toBe('c')
    expect(defaultSelectedDay([day('a', 0), day('b', 0)])).toBeNull()
  })
})

describe('relativeDay', () => {
  it('names today and yesterday, also across a month/year boundary', () => {
    expect(relativeDay('2026-12-04', '2026-12-04')).toBe('today')
    expect(relativeDay('2026-12-03', '2026-12-04')).toBe('yesterday')
    expect(relativeDay('2025-12-31', '2026-01-01')).toBe('yesterday')
    expect(relativeDay('2026-12-02', '2026-12-04')).toBeNull()
    expect(relativeDay('2026-12-05', '2026-12-04')).toBeNull()
  })
})
