import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import type { PracticeDb } from './db'
import {
  addConflictNotice,
  discardFromOutbox,
  dismissNotice,
  enqueueCreate,
  enqueueUpdate,
  listNotices,
  listOutbox,
  markAttention,
  MAX_OUTBOX_ITEMS,
  OutboxFullError,
  outboxCounts,
  recordAttempt,
  removeFromOutbox,
  requeueAttention,
} from './outbox'
import { freshDb, sessionBody, USER_A, USER_B } from './testing'

let db: PracticeDb
beforeEach(async () => {
  db = await freshDb()
})

describe('enqueueCreate', () => {
  it('keeps the order in which sessions were saved', async () => {
    const bodies = [sessionBody(), sessionBody(), sessionBody()]
    for (const [i, body] of bodies.entries()) await enqueueCreate(db, USER_A, body, 100 + i)
    const items = await listOutbox(db, USER_A)
    expect(items.map((i) => i.clientId)).toEqual(bodies.map((b) => b.client_id))
    expect(items.every((i) => i.status === 'pending' && i.attempts === 0)).toBe(true)
  })

  it('never queues the same client_id twice (a retried save is a no-op)', async () => {
    const body = sessionBody()
    expect(await enqueueCreate(db, USER_A, body, 1)).toBe('queued')
    expect(await enqueueCreate(db, USER_A, body, 2)).toBe('exists')
    expect(await listOutbox(db, USER_A)).toHaveLength(1)
  })

  it('refuses a payload the API would reject, and stores nothing', async () => {
    await expect(enqueueCreate(db, USER_A, sessionBody({ duration_seconds: 0 }), 1)).rejects.toThrow()
    await expect(enqueueCreate(db, USER_A, sessionBody({ user_id: USER_B }), 1)).rejects.toThrow()
    await expect(enqueueCreate(db, USER_A, { nope: true }, 1)).rejects.toThrow()
    expect(await db.outbox.count()).toBe(0)
  })

  it('is scoped by user: two accounts can hold the same client_id without seeing each other', async () => {
    const body = sessionBody()
    await enqueueCreate(db, USER_A, body, 1)
    expect(await enqueueCreate(db, USER_B, body, 2)).toBe('queued')
    expect(await listOutbox(db, USER_A)).toHaveLength(1)
    expect(await listOutbox(db, USER_B)).toHaveLength(1)
    expect(await outboxCounts(db, USER_A)).toEqual({ pending: 1, attention: 0 })
  })

  it('stops accepting writes when the queue is full instead of growing without bound', async () => {
    await db.outbox.bulkAdd(
      Array.from({ length: MAX_OUTBOX_ITEMS }, (_, i) => ({
        userId: USER_A,
        clientId: `c-${i}`,
        kind: 'create' as const,
        payload: sessionBody(),
        status: 'pending' as const,
        attempts: 0,
        createdAt: i,
        lastAttemptAt: null,
        lastError: null,
      })),
    )
    await expect(enqueueCreate(db, USER_A, sessionBody(), 1)).rejects.toBeInstanceOf(OutboxFullError)
    expect(await enqueueCreate(db, USER_B, sessionBody(), 1)).toBe('queued') // other users are not affected
  })
})

describe('listOutbox', () => {
  it('drops rows that no longer validate instead of blocking the queue behind them', async () => {
    await enqueueCreate(db, USER_A, sessionBody(), 1)
    await db.outbox.add({
      userId: USER_A,
      clientId: 'broken',
      kind: 'create',
      payload: { garbage: true },
      status: 'pending',
      attempts: 0,
      createdAt: 2,
      lastAttemptAt: null,
      lastError: null,
    })
    await db.outbox.add({
      userId: USER_A,
      clientId: 'alien',
      kind: 'whatever' as 'create',
      payload: sessionBody(),
      status: 'pending',
      attempts: 0,
      createdAt: 3,
      lastAttemptAt: null,
      lastError: null,
    })
    await enqueueCreate(db, USER_A, sessionBody(), 4)
    expect(await listOutbox(db, USER_A)).toHaveLength(2)
    expect(await db.outbox.count()).toBe(2)
  })
})

describe('settling items', () => {
  it('recordAttempt counts the try and keeps the item pending', async () => {
    await enqueueCreate(db, USER_A, sessionBody(), 1)
    const [item] = await listOutbox(db, USER_A)
    await recordAttempt(db, [item!.seq], { code: 'NETWORK_ERROR', message: 'offline' }, 50)
    const [after] = await listOutbox(db, USER_A)
    expect(after).toMatchObject({
      status: 'pending',
      attempts: 1,
      lastAttemptAt: 50,
      lastError: { code: 'NETWORK_ERROR' },
    })
  })

  it('markAttention parks the item; requeueAttention puts it back; discard removes it', async () => {
    await enqueueCreate(db, USER_A, sessionBody(), 1)
    await enqueueCreate(db, USER_A, sessionBody(), 2)
    const [first, second] = await listOutbox(db, USER_A)
    await markAttention(db, first!.seq, { code: 'VALIDATION_ERROR', message: 'bad' }, 9)
    expect(await outboxCounts(db, USER_A)).toEqual({ pending: 1, attention: 1 })

    expect(await requeueAttention(db, USER_A, second!.seq)).toBe(0) // not in attention: untouched
    expect(await requeueAttention(db, USER_A)).toBe(1)
    expect(await outboxCounts(db, USER_A)).toEqual({ pending: 2, attention: 0 })

    await discardFromOutbox(db, USER_A, first!.seq)
    expect((await listOutbox(db, USER_A)).map((i) => i.seq)).toEqual([second!.seq])
  })

  it('a user cannot remove or requeue another user’s rows', async () => {
    await enqueueCreate(db, USER_A, sessionBody(), 1)
    const [mine] = await listOutbox(db, USER_A)
    await removeFromOutbox(db, USER_B, mine!.seq)
    await discardFromOutbox(db, USER_B, mine!.seq)
    expect(await listOutbox(db, USER_A)).toHaveLength(1)
    await markAttention(db, mine!.seq, { code: 'X', message: 'x' }, 1)
    expect(await requeueAttention(db, USER_B)).toBe(0)
  })
})

describe('updates and notices', () => {
  const edit = {
    sessionId: '33333333-3333-4333-8333-333333333333',
    version: 2,
    changes: { notes: 'edited', mood: null },
  }

  it('queues an edit with its base version and rejects empty or unknown changes', async () => {
    expect(await enqueueUpdate(db, USER_A, edit, 1)).toBe('queued')
    expect(await enqueueUpdate(db, USER_A, edit, 2)).toBe('exists')
    const [item] = await listOutbox(db, USER_A)
    expect(item).toMatchObject({ kind: 'update', payload: { version: 2, changes: { notes: 'edited', mood: null } } })
    await expect(
      enqueueUpdate(db, USER_A, { ...edit, sessionId: '44444444-4444-4444-8444-444444444444', changes: {} }, 3),
    ).rejects.toThrow()
    await expect(
      enqueueUpdate(
        db,
        USER_A,
        { ...edit, sessionId: '55555555-5555-4555-8555-555555555555', changes: { measured_seconds: 5 } },
        3,
      ),
    ).rejects.toThrow()
  })

  it('conflict notices are per user and can be dismissed', async () => {
    await addConflictNotice(db, USER_A, edit.sessionId, 5)
    await addConflictNotice(db, USER_B, edit.sessionId, 6)
    const [mine] = await listNotices(db, USER_A)
    expect(mine).toMatchObject({ type: 'conflict', sessionId: edit.sessionId, at: 5 })
    await dismissNotice(db, USER_B, mine!.id!) // not theirs
    expect(await listNotices(db, USER_A)).toHaveLength(1)
    await dismissNotice(db, USER_A, mine!.id!)
    expect(await listNotices(db, USER_A)).toHaveLength(0)
    expect(await listNotices(db, USER_B)).toHaveLength(1)
  })
})
