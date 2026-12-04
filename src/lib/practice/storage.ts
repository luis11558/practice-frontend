import { z } from 'zod'
import { MOODS, type ActiveSession } from './session'

/** The single running practice of this device. Versioned so a future shape change can migrate or drop it. */
export const ACTIVE_KEY = 'practice.active-session.v1'
/** Same-tab subscribers (the `storage` event only fires in the *other* tabs). */
export const ACTIVE_EVENT = 'practice:active-session'

// Bounded to a sane range: a tampered localStorage value must not reach `toISOString()` (RangeError) or the API.
const timestamp = z
  .number()
  .int()
  .min(Date.UTC(2000, 0, 1))
  .max(Date.UTC(2100, 0, 1))
const segment = z.object({ start: timestamp, end: timestamp.nullable() })

const schema = z
  .object({
    clientId: z.string().min(8).max(64),
    instrumentId: z.string().min(1).max(64),
    mode: z.enum(['stopwatch', 'countdown']),
    targetSeconds: z.number().int().min(60).max(43200).nullable(),
    status: z.enum(['running', 'paused', 'finishing']),
    segments: z.array(segment).min(1).max(5000),
    title: z.string().max(120),
    goal: z.string().max(500),
    notes: z.string().max(5000),
    mood: z.enum(MOODS).nullable(),
    focus: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4), z.literal(5)]).nullable(),
    savedSeconds: z.number().int().min(1).max(86400).nullable(),
    targetNotified: z.boolean(),
    lastPersistedAt: z.number().int(),
  })
  .refine((s) => (s.mode === 'countdown') === (s.targetSeconds !== null), 'target only in countdown mode')
  .refine((s) => {
    const open = s.segments.filter((x) => x.end === null).length
    return s.status === 'running' ? open === 1 && s.segments.at(-1)?.end === null : open === 0
  }, 'segments do not match the status')

export function parseActiveSession(raw: string | null): ActiveSession | null {
  if (!raw) return null
  try {
    const parsed = schema.safeParse(JSON.parse(raw))
    return parsed.success ? (parsed.data as ActiveSession) : null
  } catch {
    return null
  }
}

export function readRawActiveSession(): string | null {
  try {
    return window.localStorage.getItem(ACTIVE_KEY)
  } catch {
    return null // storage blocked (private mode, policy): the timer still works for this page view
  }
}

export function readActiveSession(): ActiveSession | null {
  return parseActiveSession(readRawActiveSession())
}

export function writeActiveSession(session: ActiveSession, now: number): void {
  try {
    window.localStorage.setItem(ACTIVE_KEY, JSON.stringify({ ...session, lastPersistedAt: now }))
  } catch {
    // quota or blocked storage: keep going, the in-memory state is still correct
  }
  window.dispatchEvent(new Event(ACTIVE_EVENT))
}

export function clearActiveSession(): void {
  try {
    window.localStorage.removeItem(ACTIVE_KEY)
  } catch {
    // nothing to clear
  }
  window.dispatchEvent(new Event(ACTIVE_EVENT))
}
