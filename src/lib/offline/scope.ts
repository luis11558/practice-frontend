import { ACTIVE_KEY } from '@/lib/practice/storage'
import { USER_TABLES, type PracticeDb } from './db'
import { RUNTIME_CACHE_PREFIX } from './sw-policy'

/** Which account the data on this device belongs to. Read synchronously (the offline shell needs it before anything loads). */
export const SCOPE_KEY = 'practice.offline.user'
export const WIPE_CHANNEL = 'practice-offline'

export function readScopeUser(storage: Pick<Storage, 'getItem'> = window.localStorage): string | null {
  try {
    return storage.getItem(SCOPE_KEY)
  } catch {
    return null
  }
}

export type WipeDeps = {
  db: PracticeDb | null
  /** Forget in-memory TanStack Query data. */
  clearQueryClient?: () => void
  storage?: Storage | null
  cacheStorage?: Pick<CacheStorage, 'keys' | 'delete'> | null
  /** Last resort when tables cannot be cleared one by one. */
  deleteDatabase?: () => Promise<void>
}

async function clearTables(db: PracticeDb): Promise<void> {
  await db.transaction(
    'rw',
    USER_TABLES.map((name) => db[name]),
    async () => {
      await Promise.all(USER_TABLES.map((name) => db[name].clear()))
    },
  )
}

/**
 * Removes everything the app keeps about a user on this device: the local database (outbox, snapshots, the
 * persisted query cache, notices), in-memory query data, every `practice.*` localStorage key (the active
 * practice, the scope marker), and the service worker's runtime caches. Each step is independent: one that
 * fails never stops the others. Precached app files are public and stay (they are what makes the shell load).
 */
export async function wipeAllUserData(deps: WipeDeps): Promise<{ failed: string[] }> {
  const failed: string[] = []
  const step = async (name: string, run: () => void | Promise<void>) => {
    try {
      await run()
    } catch {
      failed.push(name)
    }
  }

  await step('query-client', () => deps.clearQueryClient?.())
  await step('database', async () => {
    if (!deps.db) return
    try {
      await clearTables(deps.db)
    } catch {
      if (!deps.deleteDatabase) throw new Error('database could not be cleared')
      await deps.deleteDatabase()
    }
  })
  await step('local-storage', () => {
    const storage = deps.storage
    if (!storage) return
    for (const key of Object.keys(storage)) if (key.startsWith('practice.')) storage.removeItem(key)
    storage.removeItem(ACTIVE_KEY)
  })
  await step('caches', async () => {
    const caches = deps.cacheStorage
    if (!caches) return
    for (const name of await caches.keys()) if (name.startsWith(RUNTIME_CACHE_PREFIX)) await caches.delete(name)
  })
  return { failed }
}

/** Removes rows of every user except `userId` (leftovers of another account on a shared device). */
export async function dropOtherUsers(db: PracticeDb, userId: string): Promise<void> {
  await db.transaction(
    'rw',
    USER_TABLES.map((name) => db[name]),
    async () => {
      for (const name of USER_TABLES) await db[name].where('userId').notEqual(userId).delete()
    },
  )
}

/**
 * Called with the user id verified from the JWT claims (server side), before any offline data is read or
 * written. If the device last held a different account, all of it is wiped first (account switch); rows of
 * other users are always removed. Then the marker is set to the current user.
 */
export async function ensureUserScope(userId: string, deps: WipeDeps): Promise<{ switched: boolean }> {
  const storage = deps.storage ?? null
  const previous = storage ? readScopeUser(storage) : null
  const switched = previous !== null && previous !== userId
  if (switched) await wipeAllUserData(deps)
  else if (deps.db) await dropOtherUsers(deps.db, userId).catch(() => undefined)
  try {
    storage?.setItem(SCOPE_KEY, userId)
  } catch {
    // storage blocked: the database rows are still scoped by user id
  }
  return { switched }
}
