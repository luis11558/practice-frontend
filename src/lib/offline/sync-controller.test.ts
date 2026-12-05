import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '@/lib/api/errors'
import type { PracticeDb } from './db'
import type { CreateBody } from './schemas'
import { deriveChip, POLL_MS, SyncController, type SyncControllerDeps } from './sync-controller'
import { freshDb, sessionBody, USER_A } from './testing'

let db: PracticeDb
beforeEach(async () => {
  db = await freshDb()
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] })
  vi.setSystemTime(new Date('2026-03-01T12:00:00Z'))
})
afterEach(() => vi.useRealTimers())

const networkError = () => new ApiError({ status: 0, code: 'NETWORK_ERROR', message: 'offline' })
const created = (items: CreateBody[]) => ({
  results: items.map((item, index) => ({ index, client_id: item.client_id, status: 'created' as const, error: null })),
})

function make(overrides: Partial<SyncControllerDeps> & { sendBatch?: (items: CreateBody[]) => Promise<unknown> } = {}) {
  const online = { value: true }
  const sendBatch = vi.fn(overrides.sendBatch ?? (async (items: CreateBody[]) => created(items)))
  const controller = new SyncController({
    db,
    userId: USER_A,
    transport: { sendBatch, sendUpdate: vi.fn() },
    isOnline: () => online.value,
    random: () => 1, // no jitter: delays are the ceilings 1 s, 2 s, 4 s ...
    ...overrides,
  })
  return { controller, online, sendBatch }
}

/** Lets pending work (IndexedDB, flush) settle without advancing the fake clock. */
const settle = async () => {
  // fake-indexeddb completes on real macrotasks (`setImmediate` is not faked), so yield to them several times.
  for (let i = 0; i < 40; i++) await new Promise<void>((resolve) => setImmediate(resolve))
}

describe('deriveChip', () => {
  const base = { available: true, online: true, phase: 'idle' as const, pending: 0, attention: 0 }
  it('prioritises what matters most', () => {
    expect(deriveChip({ ...base, available: false })).toBe('unavailable')
    expect(deriveChip({ ...base, phase: 'syncing', pending: 3 })).toBe('syncing')
    expect(deriveChip({ ...base, phase: 'auth', pending: 3 })).toBe('auth')
    expect(deriveChip({ ...base, online: false, pending: 3 })).toBe('offline')
    expect(deriveChip({ ...base, phase: 'waiting', pending: 3 })).toBe('error')
    expect(deriveChip({ ...base, attention: 1 })).toBe('error')
    expect(deriveChip({ ...base, pending: 2 })).toBe('pending')
    expect(deriveChip(base)).toBe('synced')
  })
})

describe('SyncController', () => {
  it('saving while online sends right away and ends synced', async () => {
    const { controller, sendBatch } = make()
    await controller.start()
    await controller.enqueue(sessionBody())
    await settle()
    expect(sendBatch).toHaveBeenCalledTimes(1)
    const snap = controller.getSnapshot()
    expect(snap).toMatchObject({ phase: 'idle', pending: 0, attention: 0, failures: 0 })
    expect(snap.lastSyncedAt).not.toBeNull()
    expect(deriveChip(snap)).toBe('synced')
  })

  it('offline: queues without any request, shows offline with the pending count, flushes on reconnect', async () => {
    const { controller, online, sendBatch } = make()
    online.value = false
    await controller.start()
    await controller.enqueue(sessionBody())
    await controller.enqueue(sessionBody())
    await settle()
    expect(sendBatch).not.toHaveBeenCalled()
    expect(controller.getSnapshot()).toMatchObject({ online: false, pending: 2 })
    expect(deriveChip(controller.getSnapshot())).toBe('offline')

    online.value = true
    controller.setOnline(true)
    await settle()
    expect(sendBatch).toHaveBeenCalledTimes(1)
    expect(sendBatch.mock.calls[0]![0]).toHaveLength(2)
    expect(controller.getSnapshot()).toMatchObject({ online: true, pending: 0, phase: 'idle' })
  })

  it('a transient failure waits with exponential backoff and retries by itself', async () => {
    let attempt = 0
    const { controller, sendBatch } = make({
      sendBatch: async (items) => {
        attempt += 1
        if (attempt <= 3) throw networkError()
        return created(items)
      },
    })
    await controller.start()
    await controller.enqueue(sessionBody())
    await settle()
    expect(controller.getSnapshot()).toMatchObject({ phase: 'waiting', failures: 1, pending: 1 })
    expect(deriveChip(controller.getSnapshot())).toBe('error')
    expect(controller.getSnapshot().nextAttemptAt).toBe(Date.now() + 1000)

    await vi.advanceTimersByTimeAsync(999)
    expect(sendBatch).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(1)
    await settle()
    expect(sendBatch).toHaveBeenCalledTimes(2)
    expect(controller.getSnapshot()).toMatchObject({ phase: 'waiting', failures: 2 })
    expect(controller.getSnapshot().nextAttemptAt).toBe(Date.now() + 2000)

    await vi.advanceTimersByTimeAsync(2000)
    await settle()
    expect(controller.getSnapshot().failures).toBe(3)
    await vi.advanceTimersByTimeAsync(4000)
    await settle()
    expect(sendBatch).toHaveBeenCalledTimes(4)
    expect(controller.getSnapshot()).toMatchObject({ phase: 'idle', failures: 0, pending: 0, nextAttemptAt: null })
  })

  it('focus / interval triggers respect the backoff; online and “sync now” bypass it', async () => {
    const { controller, sendBatch } = make({ sendBatch: async () => Promise.reject(networkError()) })
    await controller.start()
    await controller.enqueue(sessionBody())
    await settle()
    expect(sendBatch).toHaveBeenCalledTimes(1)

    await controller.trigger('visible')
    await controller.trigger('interval')
    expect(sendBatch).toHaveBeenCalledTimes(1) // still inside the backoff window

    await controller.trigger('online')
    expect(sendBatch).toHaveBeenCalledTimes(2)
    await controller.trigger('manual')
    expect(sendBatch).toHaveBeenCalledTimes(3)
  })

  it('a 401 pauses without retry timers, keeps the data, and resumes after re-auth', async () => {
    let authorised = false
    const { controller, sendBatch } = make({
      sendBatch: async (items) => {
        if (!authorised) throw new ApiError({ status: 401, code: 'UNAUTHORIZED', message: 'expired' })
        return created(items)
      },
    })
    await controller.start()
    await controller.enqueue(sessionBody())
    await settle()
    expect(controller.getSnapshot()).toMatchObject({ phase: 'auth', pending: 1 })
    expect(deriveChip(controller.getSnapshot())).toBe('auth')

    await vi.advanceTimersByTimeAsync(10 * 60_000)
    expect(sendBatch).toHaveBeenCalledTimes(1) // paused: no loop, no timers

    await controller.trigger('visible')
    expect(sendBatch).toHaveBeenCalledTimes(1)

    authorised = true
    await controller.trigger('reauth')
    await settle()
    expect(controller.getSnapshot()).toMatchObject({ phase: 'idle', pending: 0 })
  })

  it('a refused item becomes “needs attention”, shows the error chip and is not retried automatically', async () => {
    const { controller, sendBatch } = make({
      sendBatch: async (items) => ({
        results: items.map((item, index) => ({
          index,
          client_id: item.client_id,
          status: 'rejected' as const,
          error: { code: 'INSTRUMENT_NOT_ALLOWED', message: 'not yours' },
        })),
      }),
    })
    await controller.start()
    await controller.enqueue(sessionBody())
    await settle()
    const snap = controller.getSnapshot()
    expect(snap).toMatchObject({ pending: 0, attention: 1, phase: 'idle' })
    expect(snap.items[0]).toMatchObject({ status: 'attention', lastError: { code: 'INSTRUMENT_NOT_ALLOWED' } })
    expect(deriveChip(snap)).toBe('error')

    await vi.advanceTimersByTimeAsync(5 * 60_000)
    expect(sendBatch).toHaveBeenCalledTimes(1)

    await controller.discard(snap.items[0]!.seq)
    expect(controller.getSnapshot()).toMatchObject({ attention: 0, pending: 0 })
    expect(deriveChip(controller.getSnapshot())).toBe('synced')
  })

  it('“try again” on an item that needed attention sends it once more', async () => {
    let reject = true
    const { controller, sendBatch } = make({
      sendBatch: async (items) =>
        reject
          ? {
              results: items.map((item, index) => ({
                index,
                client_id: item.client_id,
                status: 'rejected' as const,
                error: { code: 'X', message: 'x' },
              })),
            }
          : created(items),
    })
    await controller.start()
    await controller.enqueue(sessionBody())
    await settle()
    reject = false
    await controller.retryAttention()
    await settle()
    expect(sendBatch).toHaveBeenCalledTimes(2)
    expect(controller.getSnapshot()).toMatchObject({ attention: 0, pending: 0 })
  })

  it('polls once a minute while something is pending, and not otherwise', async () => {
    let up = false
    const { controller, sendBatch } = make({
      sendBatch: async (items) => {
        if (!up) throw networkError()
        return created(items)
      },
    })
    await controller.start()
    await vi.advanceTimersByTimeAsync(POLL_MS * 3)
    expect(sendBatch).not.toHaveBeenCalled() // nothing pending: no traffic

    await controller.enqueue(sessionBody())
    await settle()
    up = true
    await vi.advanceTimersByTimeAsync(POLL_MS)
    await settle()
    expect(controller.getSnapshot()).toMatchObject({ pending: 0, phase: 'idle' })
    controller.stop()
  })

  it('a save that arrives during a flush is sent right after it, never dropped', async () => {
    let release: (() => void) | undefined
    const { controller, sendBatch } = make({
      sendBatch: async (items) => {
        if (items.length === 1 && !release) await new Promise<void>((resolve) => (release = resolve))
        return created(items)
      },
    })
    await controller.start()
    await controller.enqueue(sessionBody())
    await settle()
    expect(controller.getSnapshot().phase).toBe('syncing')
    await controller.enqueue(sessionBody())
    release?.()
    await settle()
    await settle()
    expect(sendBatch).toHaveBeenCalledTimes(2)
    expect(controller.getSnapshot()).toMatchObject({ pending: 0, phase: 'idle' })
  })

  it('does nothing when another tab holds the flush lock, and refreshes afterwards', async () => {
    const { controller, sendBatch } = make({ withLock: async () => null })
    await controller.start()
    await controller.enqueue(sessionBody())
    await settle()
    expect(sendBatch).not.toHaveBeenCalled()
    expect(controller.getSnapshot()).toMatchObject({ phase: 'idle', pending: 1 })
  })

  it('without IndexedDB it reports unavailable and refuses to queue (the caller keeps the practice)', async () => {
    const controller = new SyncController({
      db: null,
      userId: USER_A,
      transport: { sendBatch: vi.fn(), sendUpdate: vi.fn() },
      isOnline: () => true,
    })
    await controller.start()
    expect(deriveChip(controller.getSnapshot())).toBe('unavailable')
    await expect(controller.enqueue(sessionBody())).rejects.toThrow()
  })

  it('reports the synced numbers to refresh Home and Stats', async () => {
    const onSynced = vi.fn()
    const { controller } = make({ onSynced })
    await controller.start()
    await controller.enqueue(sessionBody())
    await settle()
    expect(onSynced).toHaveBeenCalledWith(expect.objectContaining({ created: 1 }))
  })
})
