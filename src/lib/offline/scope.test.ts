// @vitest-environment jsdom
import 'fake-indexeddb/auto'
import { QueryClient } from '@tanstack/react-query'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ACTIVE_KEY } from '@/lib/practice/storage'
import type { PracticeDb } from './db'
import { enqueueCreate, listOutbox, addConflictNotice, listNotices } from './outbox'
import { createDexiePersister } from './query-persist'
import { dropOtherUsers, ensureUserScope, readScopeUser, SCOPE_KEY, wipeAllUserData } from './scope'
import { loadSnapshot, saveSnapshot } from './snapshots'
import { RUNTIME_CACHE_PREFIX, STATIC_CACHE } from './sw-policy'
import { freshDb, sessionBody, USER_A, USER_B } from './testing'
import { z } from 'zod'

let db: PracticeDb
beforeEach(async () => {
  db = await freshDb()
  localStorage.clear()
})

function fakeCaches(names: string[]) {
  const store = new Set(names)
  return {
    store,
    keys: async () => [...store],
    delete: vi.fn(async (name: string) => store.delete(name)),
  }
}

async function fillFor(userId: string) {
  await enqueueCreate(db, userId, sessionBody(), 1)
  await saveSnapshot(db, userId, 'practice', { instruments: [1] }, 1)
  await saveSnapshot(
    db,
    userId,
    'query-cache',
    { timestamp: 1, buster: 'v1', clientState: { mutations: [], queries: [] } },
    1,
  )
  await addConflictNotice(db, userId, '33333333-3333-4333-8333-333333333333', 1)
}

describe('wipeAllUserData (logout)', () => {
  it('removes the outbox, snapshots, persisted query cache, notices, localStorage and runtime caches', async () => {
    await fillFor(USER_A)
    localStorage.setItem(ACTIVE_KEY, '{"clientId":"x"}')
    localStorage.setItem(SCOPE_KEY, USER_A)
    localStorage.setItem('practice.anything', '1')
    localStorage.setItem('theme', 'dark') // not user data: kept
    const queryClient = new QueryClient()
    queryClient.setQueryData(['dashboard'], { secret: 1 })
    const caches = fakeCaches([`${RUNTIME_CACHE_PREFIX}static-v0`, STATIC_CACHE, 'serwist-precache-v2-https://x'])

    const { failed } = await wipeAllUserData({
      db,
      clearQueryClient: () => queryClient.clear(),
      storage: localStorage,
      cacheStorage: caches,
    })

    expect(failed).toEqual([])
    expect(await db.outbox.count()).toBe(0)
    expect(await db.snapshots.count()).toBe(0)
    expect(await db.notices.count()).toBe(0)
    expect(queryClient.getQueryData(['dashboard'])).toBeUndefined()
    expect(localStorage.getItem(ACTIVE_KEY)).toBeNull()
    expect(localStorage.getItem(SCOPE_KEY)).toBeNull()
    expect(localStorage.getItem('practice.anything')).toBeNull()
    expect(localStorage.getItem('theme')).toBe('dark')
    expect([...caches.store]).toEqual(['serwist-precache-v2-https://x']) // public app files stay
  })

  it('after the wipe nothing of the user can be read back (persister, snapshots, queue)', async () => {
    await fillFor(USER_A)
    await wipeAllUserData({ db, storage: localStorage })
    expect(await createDexiePersister(db, USER_A).restoreClient()).toBeUndefined()
    expect(await loadSnapshot(db, USER_A, 'practice', z.unknown())).toBeNull()
    expect(await listOutbox(db, USER_A)).toEqual([])
    expect(await listNotices(db, USER_A)).toEqual([])
  })

  it('one failing step never stops the others, and is reported', async () => {
    await fillFor(USER_A)
    const caches = {
      keys: async () => [`${RUNTIME_CACHE_PREFIX}x`],
      delete: vi.fn().mockRejectedValue(new Error('boom')),
    }
    const { failed } = await wipeAllUserData({ db, storage: localStorage, cacheStorage: caches })
    expect(failed).toEqual(['caches'])
    expect(await db.outbox.count()).toBe(0)
  })

  it('falls back to deleting the whole database when the tables cannot be cleared', async () => {
    const broken = { transaction: vi.fn().mockRejectedValue(new Error('corrupt')) } as unknown as PracticeDb
    const deleteDatabase = vi.fn().mockResolvedValue(undefined)
    const { failed } = await wipeAllUserData({ db: broken, deleteDatabase })
    expect(failed).toEqual([])
    expect(deleteDatabase).toHaveBeenCalledOnce()
  })

  it('works when IndexedDB is unavailable', async () => {
    localStorage.setItem('practice.x', '1')
    const { failed } = await wipeAllUserData({ db: null, storage: localStorage })
    expect(failed).toEqual([])
    expect(localStorage.getItem('practice.x')).toBeNull()
  })
})

describe('ensureUserScope (account switch)', () => {
  it('the first sign-in just records the account and keeps its own rows', async () => {
    await fillFor(USER_A)
    const result = await ensureUserScope(USER_A, { db, storage: localStorage })
    expect(result.switched).toBe(false)
    expect(readScopeUser(localStorage)).toBe(USER_A)
    expect(await listOutbox(db, USER_A)).toHaveLength(1)
  })

  it('a different account wipes everything of the previous one before it can read anything', async () => {
    await fillFor(USER_A)
    localStorage.setItem(SCOPE_KEY, USER_A)
    localStorage.setItem(ACTIVE_KEY, '{"clientId":"of-A"}')
    const clearQueryClient = vi.fn()

    const result = await ensureUserScope(USER_B, { db, storage: localStorage, clearQueryClient })

    expect(result.switched).toBe(true)
    expect(clearQueryClient).toHaveBeenCalled()
    expect(await db.outbox.count()).toBe(0)
    expect(await db.snapshots.count()).toBe(0)
    expect(localStorage.getItem(ACTIVE_KEY)).toBeNull() // A's running practice must not show up for B
    expect(readScopeUser(localStorage)).toBe(USER_B)
  })

  it('without a marker (cleared localStorage) rows of other users are still removed, own rows kept', async () => {
    await fillFor(USER_A)
    await fillFor(USER_B)
    await ensureUserScope(USER_B, { db, storage: localStorage })
    expect(await listOutbox(db, USER_A)).toEqual([])
    expect(await listOutbox(db, USER_B)).toHaveLength(1)
    expect(await db.snapshots.where('userId').equals(USER_A).count()).toBe(0)
    expect(await db.snapshots.where('userId').equals(USER_B).count()).toBe(2)
  })

  it('dropOtherUsers touches only rows of other users', async () => {
    await fillFor(USER_A)
    await fillFor(USER_B)
    await dropOtherUsers(db, USER_A)
    expect(await db.outbox.where('userId').equals(USER_B).count()).toBe(0)
    expect(await db.outbox.where('userId').equals(USER_A).count()).toBe(1)
  })
})
