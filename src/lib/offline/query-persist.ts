import type { Query } from '@tanstack/react-query'
import type { PersistedClient, Persister } from '@tanstack/react-query-persist-client'
import { z } from 'zod'
import type { PracticeDb } from './db'
import { deleteSnapshot, loadSnapshot, saveSnapshot } from './snapshots'

/** Bump when the shape of a persisted response changes: older caches are then ignored instead of crashing a screen. */
export const QUERY_CACHE_VERSION = 'v1'

/** Offline data may be shown for up to a week; it always carries its "data from <date>" label. */
export const QUERY_CACHE_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000

/**
 * Only the signed-in user's own read models are persisted (allow-list by the first key segment). Friends,
 * friend requests and search results hold other people's data and never leave memory.
 */
export const PERSISTED_QUERY_ROOTS: ReadonlySet<string> = new Set(['dashboard', 'stats', 'instruments', 'me'])

export function shouldPersistQuery(query: Pick<Query, 'queryKey' | 'state'>): boolean {
  const root = query.queryKey[0]
  return query.state.status === 'success' && typeof root === 'string' && PERSISTED_QUERY_ROOTS.has(root)
}

const persistedClientSchema = z.object({
  timestamp: z.number(),
  buster: z.string(),
  clientState: z.object({ mutations: z.array(z.unknown()), queries: z.array(z.unknown()) }),
})

/** TanStack Query persister backed by the user's own row in the local database. */
export function createDexiePersister(db: PracticeDb, userId: string, now: () => number = Date.now): Persister {
  return {
    persistClient: async (client: PersistedClient) => {
      await saveSnapshot(db, userId, 'query-cache', client, now())
    },
    restoreClient: async () => {
      const found = await loadSnapshot(db, userId, 'query-cache', persistedClientSchema)
      return found ? (found.data as unknown as PersistedClient) : undefined
    },
    removeClient: async () => {
      await deleteSnapshot(db, userId, 'query-cache')
    },
  }
}
