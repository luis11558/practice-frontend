import { describe, expect, it } from 'vitest'
import {
  announcementFor,
  continuousRunMs,
  detectClockJump,
  elapsedMs,
  elapsedSeconds,
  finish,
  LONG_RUN_MS,
  pause,
  reopen,
  resume,
  splitRun,
  startSession,
  targetReachedAt,
  countdownView,
  type ActiveSession,
} from './session'

const T0 = Date.UTC(2026, 2, 1, 10, 0, 0)
const base = { clientId: 'c0000000-0000-4000-8000-000000000001', instrumentId: 'i1' }

const stopwatch = (now = T0): ActiveSession => startSession({ ...base, mode: 'stopwatch' }, now)
const countdown = (target: number, now = T0): ActiveSession =>
  startSession({ ...base, mode: 'countdown', targetSeconds: target }, now)

describe('elapsed time comes from timestamps, never from ticks', () => {
  it('a running session measures the wall-clock distance, however long the tab slept', () => {
    const s = stopwatch()
    expect(elapsedMs(s, T0)).toBe(0)
    expect(elapsedMs(s, T0 + 5_000)).toBe(5_000)
    // nothing rendered for 40 minutes (throttled tab / locked screen): the value is still exact
    expect(elapsedSeconds(s, T0 + 40 * 60_000 + 123)).toBe(40 * 60)
  })

  it('pausing stops the clock and resuming starts a new segment', () => {
    let s = stopwatch()
    s = pause(s, T0 + 60_000)
    expect(s.status).toBe('paused')
    expect(elapsedMs(s, T0 + 10 * 60_000)).toBe(60_000)
    s = resume(s, T0 + 10 * 60_000)
    expect(s.status).toBe('running')
    expect(elapsedMs(s, T0 + 10 * 60_000 + 30_000)).toBe(90_000)
    expect(s.segments).toHaveLength(2)
  })

  it('pause and resume are idempotent', () => {
    const s = stopwatch()
    expect(resume(s, T0 + 1)).toBe(s)
    const p = pause(s, T0 + 1000)
    expect(pause(p, T0 + 5000)).toBe(p)
  })

  it('finishing closes the open segment; going back reopens it as paused', () => {
    let s = finish(stopwatch(), T0 + 90_000)
    expect(s.status).toBe('finishing')
    expect(s.segments.at(-1)?.end).toBe(T0 + 90_000)
    expect(elapsedMs(s, T0 + 99_999_999)).toBe(90_000)
    s = reopen(s)
    expect(s.status).toBe('paused')
    expect(elapsedMs(s, T0 + 99_999_999)).toBe(90_000)
  })

  it('a segment can never be negative', () => {
    const s = pause(stopwatch(T0 + 10_000), T0) // end before start
    expect(elapsedMs(s, T0)).toBe(0)
  })
})

describe('countdown', () => {
  it('shows the time left, then the goal reached and the extra time', () => {
    const s = countdown(15 * 60)
    expect(countdownView(s, T0 + 60_000)).toEqual({ remaining: 14 * 60, overtime: 0, reached: false })
    expect(countdownView(s, T0 + 15 * 60_000)).toEqual({ remaining: 0, overtime: 0, reached: true })
    expect(countdownView(s, T0 + 15 * 60_000 + 133_000)).toEqual({ remaining: 0, overtime: 133, reached: true })
  })

  it('never ends the session by itself', () => {
    const s = countdown(60)
    expect(s.status).toBe('running')
    expect(countdownView(s, T0 + 3_600_000).reached).toBe(true)
    expect(s.status).toBe('running')
  })

  it('knows when the goal was reached even if nobody was looking, pauses included', () => {
    let s = countdown(10 * 60)
    s = pause(s, T0 + 4 * 60_000) // 4 min done
    s = resume(s, T0 + 20 * 60_000)
    expect(targetReachedAt(s)).toBe(T0 + 20 * 60_000 + 6 * 60_000)
    expect(targetReachedAt(stopwatch())).toBeNull()
  })
})

describe('clock safety', () => {
  it('pauses with a notice when the system clock jumps back', () => {
    const s = { ...stopwatch(), lastPersistedAt: T0 + 60_000 }
    expect(detectClockJump(s, T0 + 61_000)).toBeNull()
    const jumped = detectClockJump(s, T0 - 3_600_000)
    expect(jumped?.status).toBe('paused')
    expect(elapsedMs(jumped as ActiveSession, T0 - 3_600_000)).toBe(60_000)
  })

  it('does not interfere with paused sessions', () => {
    const s = { ...pause(stopwatch(), T0 + 1000), lastPersistedAt: T0 + 60_000 }
    expect(detectClockJump(s, T0 - 99_999)).toBeNull()
  })

  it('asks for confirmation after 6 h of continuous running and splits the run on yes', () => {
    const s = stopwatch()
    expect(continuousRunMs(s, T0 + LONG_RUN_MS - 1)).toBe(LONG_RUN_MS - 1)
    const split = splitRun(s, T0 + LONG_RUN_MS)
    expect(continuousRunMs(split, T0 + LONG_RUN_MS + 1000)).toBe(1000)
    expect(elapsedMs(split, T0 + LONG_RUN_MS + 1000)).toBe(LONG_RUN_MS + 1000)
  })
})

describe('screen reader announcements are throttled', () => {
  it('speaks on transitions and every 5 minutes, never per second', () => {
    const s = stopwatch()
    expect(announcementFor(s, T0 + 1000)).toEqual({ kind: 'started' })
    const spoken = new Set<string>()
    for (let sec = 1; sec <= 20 * 60; sec++) {
      const a = announcementFor(s, T0 + sec * 1000)
      if (a) spoken.add(JSON.stringify(a))
    }
    expect([...spoken]).toEqual([
      JSON.stringify({ kind: 'started' }),
      JSON.stringify({ kind: 'minutes', minutes: 5 }),
      JSON.stringify({ kind: 'minutes', minutes: 10 }),
      JSON.stringify({ kind: 'minutes', minutes: 15 }),
      JSON.stringify({ kind: 'minutes', minutes: 20 }),
    ])
  })

  it('announces pause and goal reached', () => {
    expect(announcementFor(pause(stopwatch(), T0 + 5000), T0 + 5000)).toEqual({ kind: 'paused' })
    expect(announcementFor(countdown(600), T0 + 600_000)).toEqual({ kind: 'goalReached' })
  })
})
