import { ApiError } from '@/lib/api/errors'
import { classifyRequestError, isTransientItemCode } from './classify'
import type { PracticeDb } from './db'
import {
  addConflictNotice,
  listOutbox,
  markAttention,
  recordAttempt,
  removeFromOutbox,
  type OutboxItem,
} from './outbox'
import { syncResponseSchema, type CreateBody, type OutboxError, type SyncResponse, type UpdatePayload } from './schemas'

/** Must match the backend `MAX_SYNC_BATCH`. */
export const SYNC_BATCH_SIZE = 50

export type SyncTransport = {
  /** `POST /v1/sessions/sync`. Resolves with the decoded body; rejects with `ApiError` on a failed request. */
  sendBatch: (items: CreateBody[]) => Promise<unknown>
  /** `PATCH /v1/sessions/{id}` with `If-Match: "<version>"`. */
  sendUpdate: (payload: UpdatePayload) => Promise<unknown>
}

export type FlushOutcome = {
  /** Created on the server now. */
  created: number
  /** Already there (a replay): counts as success. */
  duplicates: number
  /** Refused for good: parked as "needs attention". */
  rejected: number
  /** Edits dropped because the server version won. */
  conflicts: number
  /** Something transient happened: the rest of the queue is untouched and should be retried later. */
  retry: boolean
  /** A 401 stopped the flush: keep the data, wait for sign-in. */
  auth: boolean
  failure: OutboxError | null
}

export type FlushDeps = {
  db: PracticeDb
  userId: string
  transport: SyncTransport
  now: () => number
}

const empty = (): FlushOutcome => ({
  created: 0,
  duplicates: 0,
  rejected: 0,
  conflicts: 0,
  retry: false,
  auth: false,
  failure: null,
})

/** Consecutive `create` items go in one request (≤ 50); an `update` always goes alone, so the original order holds. */
function nextRun(items: OutboxItem[]): OutboxItem[] {
  const first = items[0]
  if (!first) return []
  if (first.kind === 'update') return [first]
  const run: OutboxItem[] = []
  for (const item of items) {
    if (item.kind !== 'create' || run.length >= SYNC_BATCH_SIZE) break
    run.push(item)
  }
  return run
}

async function applyBatchResponse(
  deps: FlushDeps,
  run: Extract<OutboxItem, { kind: 'create' }>[],
  body: SyncResponse,
  outcome: FlushOutcome,
): Promise<void> {
  const byIndex = new Map(body.results.map((result) => [result.index, result]))
  const stuck: number[] = []
  for (const [index, item] of run.entries()) {
    const result = byIndex.get(index)
    // The answer must be about this very item; anything else is not trusted and the item stays queued.
    if (!result || result.client_id !== item.payload.client_id) {
      stuck.push(item.seq)
      continue
    }
    if (result.status === 'created' || result.status === 'duplicate') {
      await removeFromOutbox(deps.db, deps.userId, item.seq)
      if (result.status === 'created') outcome.created += 1
      else outcome.duplicates += 1
      continue
    }
    const error = {
      code: result.error?.code ?? 'REJECTED',
      message: result.error?.message ?? 'The server rejected this session',
    }
    if (isTransientItemCode(error.code)) {
      stuck.push(item.seq)
      continue
    }
    await markAttention(deps.db, item.seq, error, deps.now())
    outcome.rejected += 1
  }
  if (stuck.length > 0) {
    const error = { code: 'BAD_RESPONSE', message: 'The sync answer did not match the request' }
    await recordAttempt(deps.db, stuck, error, deps.now())
    outcome.retry = true
    outcome.failure = error
  }
}

async function flushCreates(deps: FlushDeps, run: Extract<OutboxItem, { kind: 'create' }>[], outcome: FlushOutcome) {
  let body: SyncResponse
  try {
    const raw = await deps.transport.sendBatch(run.map((item) => item.payload))
    const parsed = syncResponseSchema.safeParse(raw)
    if (!parsed.success) throw new ApiError({ status: 502, code: 'BAD_RESPONSE', message: 'Malformed sync answer' })
    body = parsed.data
  } catch (error) {
    const failure = classifyRequestError(error)
    outcome.failure = failure.error
    if (failure.kind === 'auth') outcome.auth = true
    else if (failure.kind === 'retry') {
      outcome.retry = true
      await recordAttempt(
        deps.db,
        run.map((item) => item.seq),
        failure.error,
        deps.now(),
      )
    } else {
      // The whole request was refused (not one item): none of these can succeed as they are.
      for (const item of run) await markAttention(deps.db, item.seq, failure.error, deps.now())
      outcome.rejected += run.length
      outcome.failure = null
    }
    return
  }
  await applyBatchResponse(deps, run, body, outcome)
}

async function flushUpdate(deps: FlushDeps, item: Extract<OutboxItem, { kind: 'update' }>, outcome: FlushOutcome) {
  try {
    await deps.transport.sendUpdate(item.payload)
    await removeFromOutbox(deps.db, deps.userId, item.seq)
    outcome.created += 1
  } catch (error) {
    if (error instanceof ApiError && (error.status === 409 || error.status === 404)) {
      // The session was edited (or removed) elsewhere: the server wins, the local edit is dropped, the user is told.
      await removeFromOutbox(deps.db, deps.userId, item.seq)
      await addConflictNotice(deps.db, deps.userId, item.payload.sessionId, deps.now())
      outcome.conflicts += 1
      return
    }
    const failure = classifyRequestError(error)
    outcome.failure = failure.error
    if (failure.kind === 'auth') outcome.auth = true
    else if (failure.kind === 'retry') {
      outcome.retry = true
      await recordAttempt(deps.db, [item.seq], failure.error, deps.now())
    } else {
      await markAttention(deps.db, item.seq, failure.error, deps.now())
      outcome.rejected += 1
      outcome.failure = null
    }
  }
}

/**
 * Sends the user's pending queue in order and settles every item:
 * success / duplicate → removed; 4xx refusal → "needs attention" (no automatic retry); network, 5xx, 429 →
 * stays queued, flush stops (order is kept); 401 → stops and reports `auth`; edit conflict → server wins.
 * Only this user's rows are read, so one account's queue is never sent as another's.
 */
export async function flushOutbox(deps: FlushDeps): Promise<FlushOutcome> {
  const outcome = empty()
  const all = await listOutbox(deps.db, deps.userId)
  let queue = all.filter((item) => item.status === 'pending')
  while (queue.length > 0 && !outcome.retry && !outcome.auth) {
    const run = nextRun(queue)
    const first = run[0]
    if (!first) break
    if (first.kind === 'update') await flushUpdate(deps, first, outcome)
    else await flushCreates(deps, run as Extract<OutboxItem, { kind: 'create' }>[], outcome)
    queue = queue.slice(run.length)
  }
  return outcome
}
