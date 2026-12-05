import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '@/lib/api/errors'
import type { PracticeDb } from './db'
import { enqueueCreate, enqueueUpdate, listNotices, listOutbox, outboxCounts } from './outbox'
import type { CreateBody } from './schemas'
import { flushOutbox, SYNC_BATCH_SIZE, type SyncTransport } from './sync-engine'
import { freshDb, sessionBody, USER_A, USER_B } from './testing'

let db: PracticeDb
beforeEach(async () => {
  db = await freshDb()
})

const apiError = (status: number, code: string) => new ApiError({ status, code, message: `${code} message` })

/** A server that answers like `POST /v1/sessions/sync`: per-item results by index. */
function serverAnswering(
  status: (item: CreateBody, index: number) => 'created' | 'duplicate' | 'rejected',
  code = 'VALIDATION_ERROR',
) {
  return vi.fn(async (items: CreateBody[]) => ({
    results: items.map((item, index) => {
      const s = status(item, index)
      return {
        index,
        client_id: item.client_id,
        status: s,
        error: s === 'rejected' ? { code, message: 'nope', fields: ['duration_seconds'] } : null,
      }
    }),
  }))
}

const transport = (
  sendBatch: SyncTransport['sendBatch'],
  sendUpdate: SyncTransport['sendUpdate'] = vi.fn(),
): SyncTransport => ({
  sendBatch,
  sendUpdate,
})

const flush = (t: SyncTransport, userId = USER_A) => flushOutbox({ db, userId, transport: t, now: () => 1000 })

async function queue(n: number, userId = USER_A) {
  const bodies = Array.from({ length: n }, () => sessionBody())
  for (const [i, body] of bodies.entries()) await enqueueCreate(db, userId, body, i)
  return bodies
}

describe('flushOutbox', () => {
  it('sends the queue in order in one batch and empties it', async () => {
    const bodies = await queue(3)
    const send = serverAnswering(() => 'created')
    const outcome = await flush(transport(send))
    expect(send).toHaveBeenCalledOnce()
    expect(send.mock.calls[0]![0].map((b) => b.client_id)).toEqual(bodies.map((b) => b.client_id))
    expect(outcome).toMatchObject({ created: 3, duplicates: 0, rejected: 0, retry: false, auth: false })
    expect(await listOutbox(db, USER_A)).toEqual([])
  })

  it('splits long queues in batches of at most 50, keeping the global order', async () => {
    const bodies = await queue(SYNC_BATCH_SIZE + 5)
    const send = serverAnswering(() => 'created')
    await flush(transport(send))
    expect(send.mock.calls.map((c) => c[0].length)).toEqual([50, 5])
    expect(send.mock.calls.flatMap((c) => c[0].map((b) => b.client_id))).toEqual(bodies.map((b) => b.client_id))
  })

  it('a duplicate (replay answered by the server) counts as success and leaves the queue', async () => {
    await queue(2)
    const outcome = await flush(transport(serverAnswering(() => 'duplicate')))
    expect(outcome).toMatchObject({ created: 0, duplicates: 2, retry: false })
    expect(await outboxCounts(db, USER_A)).toEqual({ pending: 0, attention: 0 })
  })

  it('a refused item needs attention with its reason and is NOT retried; the others still go through', async () => {
    const [a, b, c] = await queue(3)
    const send = serverAnswering(
      (item) => (item.client_id === b!.client_id ? 'rejected' : 'created'),
      'SESSION_IN_FUTURE',
    )
    const outcome = await flush(transport(send))
    expect(outcome).toMatchObject({ created: 2, rejected: 1, retry: false })
    const left = await listOutbox(db, USER_A)
    expect(left.map((i) => i.clientId)).toEqual([b!.client_id])
    expect(left[0]).toMatchObject({ status: 'attention', lastError: { code: 'SESSION_IN_FUTURE' } })

    // a second flush leaves it alone (no retry loop)
    const again = serverAnswering(() => 'created')
    await flush(transport(again))
    expect(again).not.toHaveBeenCalled()
    expect([a, c].length).toBe(2)
  })

  it.each([
    ['network failure', new ApiError({ status: 0, code: 'NETWORK_ERROR', message: 'offline' })],
    ['server error', apiError(503, 'SERVICE_UNAVAILABLE')],
    ['rate limit', apiError(429, 'RATE_LIMITED')],
  ])('%s keeps everything queued, counts the attempt and asks for a retry later', async (_name, error) => {
    await queue(2)
    const outcome = await flush(transport(vi.fn().mockRejectedValue(error)))
    expect(outcome).toMatchObject({ retry: true, auth: false, created: 0 })
    const items = await listOutbox(db, USER_A)
    expect(items.map((i) => [i.status, i.attempts])).toEqual([
      ['pending', 1],
      ['pending', 1],
    ])
    expect(items[0]!.lastError).toMatchObject({ code: error.code })
  })

  it('stops at the first transient failure so later batches are not sent out of order', async () => {
    await queue(SYNC_BATCH_SIZE + 1)
    const send = vi.fn().mockRejectedValue(apiError(500, 'INTERNAL'))
    await flush(transport(send))
    expect(send).toHaveBeenCalledTimes(1)
    expect(await outboxCounts(db, USER_A)).toEqual({ pending: SYNC_BATCH_SIZE + 1, attention: 0 })
  })

  it('a 401 pauses (auth) and keeps all data untouched, without counting attempts', async () => {
    await queue(2)
    const outcome = await flush(transport(vi.fn().mockRejectedValue(apiError(401, 'UNAUTHORIZED'))))
    expect(outcome).toMatchObject({ auth: true, retry: false })
    const items = await listOutbox(db, USER_A)
    expect(items.map((i) => [i.status, i.attempts])).toEqual([
      ['pending', 0],
      ['pending', 0],
    ])
  })

  it('a refused whole request (4xx) parks the batch as needs-attention instead of looping', async () => {
    await queue(2)
    const outcome = await flush(transport(vi.fn().mockRejectedValue(apiError(422, 'VALIDATION_ERROR'))))
    expect(outcome).toMatchObject({ rejected: 2, retry: false, failure: null })
    expect(await outboxCounts(db, USER_A)).toEqual({ pending: 0, attention: 2 })
  })

  it('does not trust an answer that is malformed or about other items: keeps them queued and retries later', async () => {
    const [a] = await queue(2)
    const malformed = await flush(transport(vi.fn().mockResolvedValue({ nope: 1 })))
    expect(malformed).toMatchObject({ retry: true })
    const wrong = await flush(
      transport(
        vi.fn(async () => ({
          results: [
            { index: 0, client_id: 'ffffffff-ffff-4fff-8fff-ffffffffffff', status: 'created', error: null },
            { index: 1, client_id: a!.client_id, status: 'created', error: null },
          ],
        })),
      ),
    )
    expect(wrong.retry).toBe(true)
    expect((await listOutbox(db, USER_A)).length).toBeGreaterThan(0)
  })

  it('only flushes the signed-in user’s queue', async () => {
    await queue(1, USER_A)
    await queue(2, USER_B)
    const send = serverAnswering(() => 'created')
    await flush(transport(send), USER_A)
    expect(send.mock.calls[0]![0]).toHaveLength(1)
    expect(await outboxCounts(db, USER_B)).toEqual({ pending: 2, attention: 0 })
  })

  it('sending is idempotent end to end: replaying the same queue after a lost response creates nothing twice', async () => {
    const bodies = await queue(2)
    const stored = new Map<string, CreateBody>()
    const server = vi.fn(async (items: CreateBody[]) => ({
      results: items.map((item, index) => {
        const had = stored.has(item.client_id)
        stored.set(item.client_id, item)
        return { index, client_id: item.client_id, status: had ? 'duplicate' : 'created', error: null }
      }),
    }))
    // first attempt: the server stores them but the response is lost
    const lost = vi.fn(async (items: CreateBody[]) => {
      await server(items)
      throw new ApiError({ status: 0, code: 'NETWORK_ERROR', message: 'lost' })
    })
    expect((await flush(transport(lost))).retry).toBe(true)
    const outcome = await flush(transport(server))
    expect(outcome).toMatchObject({ created: 0, duplicates: 2 })
    expect(stored.size).toBe(bodies.length)
    expect(await listOutbox(db, USER_A)).toEqual([])
  })
})

describe('edits (If-Match)', () => {
  const edit = { sessionId: '33333333-3333-4333-8333-333333333333', version: 4, changes: { notes: 'mine' } }

  it('sends an edit with its base version and removes it on success', async () => {
    await enqueueUpdate(db, USER_A, edit, 1)
    const sendUpdate = vi.fn().mockResolvedValue({})
    const outcome = await flush(transport(vi.fn(), sendUpdate))
    expect(sendUpdate).toHaveBeenCalledWith(edit)
    expect(outcome.created).toBe(1)
    expect(await listOutbox(db, USER_A)).toEqual([])
  })

  it.each([409, 404])(
    'a %i means it was changed elsewhere: the server wins, the edit is dropped and the user is told',
    async (status) => {
      await enqueueUpdate(db, USER_A, edit, 1)
      const outcome = await flush(transport(vi.fn(), vi.fn().mockRejectedValue(apiError(status, 'VERSION_CONFLICT'))))
      expect(outcome).toMatchObject({ conflicts: 1, retry: false, rejected: 0 })
      expect(await listOutbox(db, USER_A)).toEqual([])
      expect(await listNotices(db, USER_A)).toMatchObject([{ type: 'conflict', sessionId: edit.sessionId }])
    },
  )

  it('keeps the order between creates and edits (an edit never overtakes an earlier create)', async () => {
    const [first] = await queue(1)
    await enqueueUpdate(db, USER_A, edit, 2)
    const [second] = await queue(1)
    const calls: string[] = []
    const send = vi.fn(async (items: CreateBody[]) => {
      calls.push(`batch:${items.map((i) => i.client_id).join(',')}`)
      return {
        results: items.map((item, index) => ({ index, client_id: item.client_id, status: 'created', error: null })),
      }
    })
    const sendUpdate = vi.fn(async () => {
      calls.push('update')
      return {}
    })
    await flush(transport(send, sendUpdate))
    expect(calls).toEqual([`batch:${first!.client_id}`, 'update', `batch:${second!.client_id}`])
  })

  it('a transient failure on an edit keeps it queued and stops the flush', async () => {
    await enqueueUpdate(db, USER_A, edit, 1)
    await queue(1)
    const send = vi.fn()
    const outcome = await flush(transport(send, vi.fn().mockRejectedValue(apiError(503, 'SERVICE_UNAVAILABLE'))))
    expect(outcome.retry).toBe(true)
    expect(send).not.toHaveBeenCalled()
    expect(await outboxCounts(db, USER_A)).toEqual({ pending: 2, attention: 0 })
  })

  it('a validation refusal of an edit needs attention', async () => {
    await enqueueUpdate(db, USER_A, edit, 1)
    const outcome = await flush(transport(vi.fn(), vi.fn().mockRejectedValue(apiError(422, 'VALIDATION_ERROR'))))
    expect(outcome.rejected).toBe(1)
    expect(await outboxCounts(db, USER_A)).toEqual({ pending: 0, attention: 1 })
  })
})
