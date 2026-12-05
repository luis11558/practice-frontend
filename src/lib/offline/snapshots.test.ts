import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import type { PersistedClient } from '@tanstack/react-query-persist-client'
import { z } from 'zod'
import type { PracticeDb } from './db'
import { createDexiePersister, QUERY_CACHE_VERSION, shouldPersistQuery } from './query-persist'
import { deleteSnapshot, loadSnapshot, MAX_SNAPSHOT_CHARS, saveSnapshot } from './snapshots'
import { freshDb, USER_A, USER_B } from './testing'

let db: PracticeDb
beforeEach(async () => {
  db = await freshDb()
})

const schema = z.object({ name: z.string() })

describe('snapshots (read-model cache)', () => {
  it('returns the last data of that user with its date', async () => {
    await saveSnapshot(db, USER_A, 'profile', { name: 'Ana' }, 1234)
    expect(await loadSnapshot(db, USER_A, 'profile', schema)).toEqual({ data: { name: 'Ana' }, savedAt: 1234 })
  })

  it('never mixes users: B cannot read A’s snapshot, even by a tampered row', async () => {
    await saveSnapshot(db, USER_A, 'profile', { name: 'Ana' }, 1)
    expect(await loadSnapshot(db, USER_B, 'profile', schema)).toBeNull()
    await db.snapshots.put({
      key: `${USER_B}:profile`,
      userId: USER_A,
      name: 'profile',
      json: '{"name":"Ana"}',
      savedAt: 1,
    })
    expect(await loadSnapshot(db, USER_B, 'profile', schema)).toBeNull()
  })

  it('a corrupt or outdated snapshot is deleted and reads as “no data”', async () => {
    await db.snapshots.put({
      key: `${USER_A}:practice`,
      userId: USER_A,
      name: 'practice',
      json: '{not json',
      savedAt: 1,
    })
    expect(await loadSnapshot(db, USER_A, 'practice', schema)).toBeNull()
    await saveSnapshot(db, USER_A, 'practice', { other: 1 }, 1)
    expect(await loadSnapshot(db, USER_A, 'practice', schema)).toBeNull()
    expect(await db.snapshots.count()).toBe(0)
  })

  it('refuses a snapshot above the size bound and keeps the previous one', async () => {
    await saveSnapshot(db, USER_A, 'profile', { name: 'Ana' }, 1)
    expect(await saveSnapshot(db, USER_A, 'profile', { name: 'x'.repeat(MAX_SNAPSHOT_CHARS) }, 2)).toBe(false)
    expect(await loadSnapshot(db, USER_A, 'profile', schema)).toMatchObject({ data: { name: 'Ana' } })
  })

  it('deleteSnapshot removes one entry only', async () => {
    await saveSnapshot(db, USER_A, 'profile', { name: 'a' }, 1)
    await saveSnapshot(db, USER_A, 'tuner', { name: 'b' }, 1)
    await deleteSnapshot(db, USER_A, 'profile')
    expect(await loadSnapshot(db, USER_A, 'profile', schema)).toBeNull()
    expect(await loadSnapshot(db, USER_A, 'tuner', schema)).not.toBeNull()
  })
})

describe('query persistence', () => {
  const client = {
    timestamp: 5,
    buster: QUERY_CACHE_VERSION,
    clientState: { mutations: [], queries: [{ queryKey: ['dashboard'] }] },
  } as unknown as PersistedClient

  it('round-trips the cache per user and never returns another user’s', async () => {
    await createDexiePersister(db, USER_A).persistClient(client)
    expect(await createDexiePersister(db, USER_A).restoreClient()).toEqual(client)
    expect(await createDexiePersister(db, USER_B).restoreClient()).toBeUndefined()
  })

  it('removeClient drops it, and garbage in the store restores as nothing', async () => {
    const persister = createDexiePersister(db, USER_A)
    await persister.persistClient(client)
    await persister.removeClient()
    expect(await persister.restoreClient()).toBeUndefined()
    await db.snapshots.put({
      key: `${USER_A}:query-cache`,
      userId: USER_A,
      name: 'query-cache',
      json: '[1,2]',
      savedAt: 1,
    })
    expect(await persister.restoreClient()).toBeUndefined()
  })

  it('persists only the user’s own read models (allow-list), never friends or search', () => {
    const query = (root: string, status: 'success' | 'error' | 'pending' = 'success') =>
      ({ queryKey: [root, 1], state: { status } }) as never
    for (const ok of ['dashboard', 'stats', 'instruments', 'me']) expect(shouldPersistQuery(query(ok))).toBe(true)
    for (const no of ['friends', 'friend-requests', 'friend-search', 'unknown'])
      expect(shouldPersistQuery(query(no))).toBe(false)
    expect(shouldPersistQuery(query('dashboard', 'error'))).toBe(false)
    expect(shouldPersistQuery(query('dashboard', 'pending'))).toBe(false)
  })
})
