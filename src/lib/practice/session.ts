/**
 * Practice timer state machine (doc 05 §3). Pure functions, no React, no `Date.now()` inside:
 * every function receives `now`, so the same code is deterministic under test.
 *
 * Elapsed time is always computed from real timestamps (`segments`), never accumulated by ticks, so a
 * throttled tab, a locked screen or an app switch cannot make the clock drift.
 */

export const MOODS = ['excellent', 'motivated', 'calm', 'normal', 'frustrated', 'tired'] as const
export type Mood = (typeof MOODS)[number]

export const FOCUS_LEVELS = [1, 2, 3, 4, 5] as const
export type Focus = (typeof FOCUS_LEVELS)[number]

export type Mode = 'stopwatch' | 'countdown'
export type Status = 'running' | 'paused' | 'finishing'

/** Epoch milliseconds. `end === null` is the currently open segment (only while running). */
export type Segment = { start: number; end: number | null }

export type ActiveSession = {
  /** Generated when the practice starts: the idempotency key of the save (`UNIQUE(user_id, client_id)`). */
  clientId: string
  instrumentId: string
  mode: Mode
  targetSeconds: number | null
  status: Status
  segments: Segment[]
  title: string
  goal: string
  notes: string
  mood: Mood | null
  focus: Focus | null
  /** The duration the user wants saved; `null` = the measured one. Editable after the practice (L6). */
  savedSeconds: number | null
  /** The goal alert (sound/vibration) already fired, so a reload does not repeat it. */
  targetNotified: boolean
  lastPersistedAt: number
}

export type StartInput = {
  clientId: string
  instrumentId: string
  mode: Mode
  targetSeconds?: number | null
  title?: string
  goal?: string
}

/** After this much continuous running the app asks "are you still practicing?" (doc 05). */
export const LONG_RUN_MS = 6 * 60 * 60 * 1000
const ANNOUNCE_EVERY_MIN = 5

export function startSession(input: StartInput, now: number): ActiveSession {
  return {
    clientId: input.clientId,
    instrumentId: input.instrumentId,
    mode: input.mode,
    targetSeconds: input.mode === 'countdown' ? (input.targetSeconds ?? null) : null,
    status: 'running',
    segments: [{ start: now, end: null }],
    title: input.title ?? '',
    goal: input.goal ?? '',
    notes: '',
    mood: null,
    focus: null,
    savedSeconds: null,
    targetNotified: false,
    lastPersistedAt: now,
  }
}

function closeOpen(segments: Segment[], at: number): Segment[] {
  return segments.map((segment) => (segment.end === null ? { start: segment.start, end: at } : segment))
}

export function pause(session: ActiveSession, now: number): ActiveSession {
  if (session.status !== 'running') return session
  return { ...session, status: 'paused', segments: closeOpen(session.segments, now) }
}

export function resume(session: ActiveSession, now: number): ActiveSession {
  if (session.status !== 'paused') return session
  return { ...session, status: 'running', segments: [...session.segments, { start: now, end: null }] }
}

/** Closes the clock and moves to the summary (`finishing`). Nothing is saved yet. */
export function finish(session: ActiveSession, now: number): ActiveSession {
  if (session.status === 'finishing') return session
  return { ...session, status: 'finishing', segments: closeOpen(session.segments, now) }
}

/** "Back to the practice" from the summary: the clock stays stopped until the user resumes. */
export function reopen(session: ActiveSession): ActiveSession {
  if (session.status !== 'finishing') return session
  return { ...session, status: 'paused' }
}

export function elapsedMs(session: ActiveSession, now: number): number {
  return session.segments.reduce((total, { start, end }) => total + Math.max(0, (end ?? now) - start), 0)
}

export function elapsedSeconds(session: ActiveSession, now: number): number {
  return Math.floor(elapsedMs(session, now) / 1000)
}

export type CountdownView = { remaining: number; overtime: number; reached: boolean }

/** Seconds left, extra seconds past the goal, and whether the goal was reached. Never ends the session. */
export function countdownView(session: ActiveSession, now: number): CountdownView {
  const targetMs = (session.targetSeconds ?? 0) * 1000
  const ms = elapsedMs(session, now)
  const reached = session.mode === 'countdown' && ms >= targetMs
  return {
    remaining: Math.max(0, Math.ceil((targetMs - ms) / 1000)),
    overtime: reached ? Math.floor((ms - targetMs) / 1000) : 0,
    reached,
  }
}

/** Wall-clock instant at which the countdown goal was (or will be) reached; `null` for the free stopwatch. */
export function targetReachedAt(session: ActiveSession): number | null {
  if (session.mode !== 'countdown' || session.targetSeconds === null) return null
  let remaining = session.targetSeconds * 1000
  for (const { start, end } of session.segments) {
    const length = end === null ? Number.POSITIVE_INFINITY : Math.max(0, end - start)
    if (length >= remaining) return start + remaining
    remaining -= length
  }
  return null
}

/**
 * A running session whose clock went backwards since the last save (manual change, NTP step) would show a
 * wrong duration. It is paused at the last known good instant; the caller shows a notice.
 */
export function detectClockJump(session: ActiveSession, now: number): ActiveSession | null {
  if (session.status !== 'running' || now >= session.lastPersistedAt - 1000) return null
  return pause(session, session.lastPersistedAt)
}

export function continuousRunMs(session: ActiveSession, now: number): number {
  const open = session.segments.find((segment) => segment.end === null)
  return open ? Math.max(0, now - open.start) : 0
}

/** "Yes, I am still practicing": the time already counted stays; the continuous-run clock restarts. */
export function splitRun(session: ActiveSession, now: number): ActiveSession {
  if (session.status !== 'running') return session
  return { ...session, segments: [...closeOpen(session.segments, now), { start: now, end: null }] }
}

export type Announcement =
  | { kind: 'started' }
  | { kind: 'resumed' }
  | { kind: 'paused' }
  | { kind: 'goalReached' }
  | { kind: 'minutes'; minutes: number }

/**
 * What a screen reader should currently be told. It changes only on transitions and every 5 minutes, so the
 * live region does not chatter every second (the visible clock is `aria-live="off"`).
 */
export function announcementFor(session: ActiveSession, now: number): Announcement | null {
  if (session.status === 'finishing') return null
  if (session.status === 'paused') return { kind: 'paused' }
  if (countdownView(session, now).reached) return { kind: 'goalReached' }
  const minutes = Math.floor(elapsedSeconds(session, now) / 60 / ANNOUNCE_EVERY_MIN) * ANNOUNCE_EVERY_MIN
  if (minutes >= ANNOUNCE_EVERY_MIN) return { kind: 'minutes', minutes }
  return { kind: session.segments.length > 1 ? 'resumed' : 'started' }
}

export function formatClock(totalSeconds: number, forceHours = false): string {
  const safe = Math.max(0, Math.floor(totalSeconds))
  const hours = Math.floor(safe / 3600)
  const minutes = Math.floor((safe % 3600) / 60)
  const seconds = safe % 60
  const mm = String(minutes).padStart(2, '0')
  const ss = String(seconds).padStart(2, '0')
  return hours > 0 || forceHours ? `${hours}:${mm}:${ss}` : `${mm}:${ss}`
}
