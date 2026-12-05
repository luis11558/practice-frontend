import Dexie from 'dexie'
import { DB_NAME, resetSharedDb, type PracticeDb } from './db'
import type { WipeDeps } from './scope'

/** The real browser objects a wipe or an account-scope check works on. */
export function browserWipeDeps(db: PracticeDb | null, clearQueryClient?: () => void): WipeDeps {
  return {
    db,
    ...(clearQueryClient ? { clearQueryClient } : {}),
    storage: window.localStorage,
    cacheStorage: 'caches' in window ? window.caches : null,
    deleteDatabase: async () => {
      resetSharedDb()
      await Dexie.delete(DB_NAME)
    },
  }
}
