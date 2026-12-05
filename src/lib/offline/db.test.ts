import 'fake-indexeddb/auto'
import Dexie from 'dexie'
import { describe, expect, it } from 'vitest'
import { PracticeDb, openDb } from './db'

const name = () => `practice-db-${Math.random().toString(36).slice(2)}`

describe('openDb', () => {
  it('opens a fresh database with the current schema', async () => {
    const db = await openDb(name())
    expect(db.tables.map((t) => t.name).sort()).toEqual(['notices', 'outbox', 'snapshots'])
    db.close()
  })

  it('keeps existing data when it opens normally', async () => {
    const n = name()
    const first = await openDb(n)
    await first.snapshots.put({ key: 'u:practice', userId: 'u', name: 'practice', json: '{}', savedAt: 1 })
    first.close()
    const second = await openDb(n)
    expect(await second.snapshots.count()).toBe(1)
    second.close()
  })

  it('a database written by a NEWER build (cannot be opened) is dropped and recreated, not bricked', async () => {
    const n = name()
    const future = new Dexie(n)
    future.version(9).stores({ somethingElse: '++id' })
    await future.open()
    await future.table('somethingElse').add({ value: 1 })
    future.close()

    const db = await openDb(n)
    expect(db).toBeInstanceOf(PracticeDb)
    expect(await db.outbox.count()).toBe(0)
    await db.outbox.add({
      userId: 'u',
      clientId: 'c',
      kind: 'create',
      payload: {},
      status: 'pending',
      attempts: 0,
      createdAt: 1,
      lastAttemptAt: null,
      lastError: null,
    })
    expect(await db.outbox.count()).toBe(1)
    db.close()
  })

  it('enforces one queued write per user and client id', async () => {
    const db = await openDb(name())
    const row = (userId: string) => ({
      userId,
      clientId: 'c',
      kind: 'create' as const,
      payload: {},
      status: 'pending' as const,
      attempts: 0,
      createdAt: 1,
      lastAttemptAt: null,
      lastError: null,
    })
    await db.outbox.add(row('u'))
    await expect(db.outbox.add(row('u'))).rejects.toMatchObject({ name: 'ConstraintError' })
    await db.outbox.add(row('other'))
    expect(await db.outbox.count()).toBe(2)
    db.close()
  })
})
