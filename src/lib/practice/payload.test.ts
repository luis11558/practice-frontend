import { describe, expect, it } from 'vitest'
import { buildCreatePayload, adjustSavedSeconds, MAX_SAVED_SECONDS } from './payload'
import { finish, pause, resume, startSession } from './session'

const T0 = Date.UTC(2026, 2, 1, 10, 0, 0)
const ids = { clientId: 'c0000000-0000-4000-8000-000000000001', instrumentId: 'i1' }

describe('buildCreatePayload', () => {
  it('keeps the measured time and the saved time apart', () => {
    let s = startSession({ ...ids, mode: 'stopwatch', title: ' Bach ', goal: 'm. 1-8' }, T0)
    s = pause(s, T0 + 10 * 60_000)
    s = resume(s, T0 + 15 * 60_000)
    s = finish(s, T0 + 20 * 60_000 + 700)
    const body = buildCreatePayload({ ...s, savedSeconds: 25 * 60 }, 'America/Mexico_City')
    expect(body).toMatchObject({
      client_id: ids.clientId,
      instrument_id: 'i1',
      mode: 'stopwatch',
      source: 'timer',
      started_at: new Date(T0).toISOString(),
      ended_at: new Date(T0 + 20 * 60_000 + 700).toISOString(),
      measured_seconds: 15 * 60,
      duration_seconds: 25 * 60,
      title: 'Bach',
      description: 'm. 1-8',
      timezone: 'America/Mexico_City',
    })
    expect(body).not.toHaveProperty('target_duration_seconds')
  })

  it('defaults the saved duration to the measured one', () => {
    const s = finish(startSession({ ...ids, mode: 'stopwatch' }, T0), T0 + 47 * 60_000 + 52_000)
    const body = buildCreatePayload(s, 'UTC')
    expect(body.measured_seconds).toBe(47 * 60 + 52)
    expect(body.duration_seconds).toBe(47 * 60 + 52)
  })

  it('sends the countdown target, optional fields only when present, and a valid end', () => {
    const s = finish(startSession({ ...ids, mode: 'countdown', targetSeconds: 1800 }, T0), T0)
    const body = buildCreatePayload({ ...s, mood: 'calm', focus: 4, notes: '  ' }, 'UTC')
    expect(body.target_duration_seconds).toBe(1800)
    expect(body.mood).toBe('calm')
    expect(body.focus_score).toBe(4)
    expect(body).not.toHaveProperty('notes')
    expect(body.duration_seconds).toBe(1) // never below the API minimum
    expect(new Date(body.ended_at).getTime()).toBeGreaterThan(new Date(body.started_at).getTime())
  })

  it('clamps an absurd saved duration to 24 h', () => {
    const s = finish(startSession({ ...ids, mode: 'stopwatch' }, T0), T0 + 60_000)
    expect(buildCreatePayload({ ...s, savedSeconds: 10 ** 7 }, 'UTC').duration_seconds).toBe(MAX_SAVED_SECONDS)
  })
})

describe('adjustSavedSeconds', () => {
  it('moves in minutes and stays inside 1 s .. 24 h', () => {
    expect(adjustSavedSeconds(47 * 60 + 52, 5)).toBe(52 * 60 + 52)
    expect(adjustSavedSeconds(3 * 60, -5)).toBe(60) // never below one minute when stepping down
    expect(adjustSavedSeconds(MAX_SAVED_SECONDS - 60, 5)).toBe(MAX_SAVED_SECONDS)
  })
})

describe('API limits (verify T4.4/T4.5)', () => {
  it('never sends measured_seconds above the API limit (172800) after a multi-day run', () => {
    const s = finish(startSession({ ...ids, mode: 'stopwatch' }, T0), T0 + 3 * 86_400_000)
    expect(buildCreatePayload(s, 'UTC').measured_seconds).toBeLessThanOrEqual(172_800)
  })
})
