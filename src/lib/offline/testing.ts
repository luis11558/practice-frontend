import { PracticeDb } from './db'

let counter = 0

/** A fresh in-memory database per test (needs `import 'fake-indexeddb/auto'` in the test file). */
export async function freshDb(): Promise<PracticeDb> {
  counter += 1
  const db = new PracticeDb(`practice-test-${counter}-${Math.random().toString(36).slice(2)}`)
  await db.open()
  return db
}

export const USER_A = '11111111-1111-4111-8111-111111111111'
export const USER_B = '22222222-2222-4222-8222-222222222222'
export const INSTRUMENT = 'a0000000-0000-4000-8000-000000000001'

let ids = 0

/** A valid `POST /v1/sessions` body; `n` makes `client_id` deterministic and distinct. */
export function sessionBody(overrides: Record<string, unknown> = {}) {
  ids += 1
  const clientId = `00000000-0000-4000-8000-${String(ids).padStart(12, '0')}`
  return {
    client_id: clientId,
    instrument_id: INSTRUMENT,
    mode: 'stopwatch',
    source: 'timer',
    started_at: '2026-03-01T10:00:00.000Z',
    ended_at: '2026-03-01T10:30:00.000Z',
    measured_seconds: 1800,
    duration_seconds: 1800,
    timezone: 'UTC',
    ...overrides,
  }
}
