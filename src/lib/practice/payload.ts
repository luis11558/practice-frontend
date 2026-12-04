import { elapsedMs, type ActiveSession } from './session'

/** The API rejects `measured_seconds` above 48 h (schemas.py); a longer run is clamped instead of becoming unsaveable. */
export const MAX_MEASURED_SECONDS = 172_800
export const MAX_SAVED_SECONDS = 86_400
const MIN_STEP_SECONDS = 60

/** Body of `POST /v1/sessions` (see the backend `SessionCreate`). */
export type CreateSessionBody = {
  client_id: string
  instrument_id: string
  mode: 'stopwatch' | 'countdown'
  source: 'timer'
  started_at: string
  ended_at: string
  measured_seconds: number
  duration_seconds: number
  target_duration_seconds?: number
  title?: string
  description?: string
  notes?: string
  mood?: string
  focus_score?: number
  timezone: string
}

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))

/**
 * `measured_seconds` is what the timer measured (immutable on the server); `duration_seconds` is what the
 * user chose to keep (defaults to the measured value). The server stores both and flags a difference as
 * "adjusted".
 */
export function buildCreatePayload(session: ActiveSession, timezone: string): CreateSessionBody {
  const first = session.segments[0]
  const last = session.segments.at(-1)
  const startedAt = first?.start ?? session.lastPersistedAt
  // never equal to the start: the database requires ended_at > started_at
  const endedAt = Math.max((last?.end ?? session.lastPersistedAt) as number, startedAt + 1000)
  const measured = Math.floor(elapsedMs(session, endedAt) / 1000)

  const body: CreateSessionBody = {
    client_id: session.clientId,
    instrument_id: session.instrumentId,
    mode: session.mode,
    source: 'timer',
    started_at: new Date(startedAt).toISOString(),
    ended_at: new Date(endedAt).toISOString(),
    measured_seconds: Math.min(measured, MAX_MEASURED_SECONDS),
    duration_seconds: clamp(session.savedSeconds ?? measured, 1, MAX_SAVED_SECONDS),
    timezone,
  }
  if (session.mode === 'countdown' && session.targetSeconds !== null) {
    body.target_duration_seconds = session.targetSeconds
  }
  const title = session.title.trim()
  const goal = session.goal.trim()
  const notes = session.notes.trim()
  if (title) body.title = title
  if (goal) body.description = goal
  if (notes) body.notes = notes
  if (session.mood) body.mood = session.mood
  if (session.focus) body.focus_score = session.focus
  return body
}

/** The ±5 min buttons of the summary: whole minutes, kept inside 1 s .. 24 h. */
export function adjustSavedSeconds(seconds: number, deltaMinutes: number): number {
  const next = seconds + deltaMinutes * 60
  if (deltaMinutes < 0) return Math.min(seconds, Math.max(MIN_STEP_SECONDS, next))
  return Math.min(MAX_SAVED_SECONDS, next)
}
