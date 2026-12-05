import Dexie, { type Table } from 'dexie'

export const DB_NAME = 'practice-offline'

export type OutboxStatus = 'pending' | 'attention'

/** One queued write. `payload` is untrusted on read (IndexedDB can be edited or corrupted) and re-validated. */
export type OutboxRow = {
  seq?: number
  userId: string
  /** Idempotency key: the session `client_id` (create) or the session id (update). */
  clientId: string
  kind: 'create' | 'update'
  payload: unknown
  status: OutboxStatus
  attempts: number
  createdAt: number
  lastAttemptAt: number | null
  lastError: { code: string; message: string } | null
}

/** Last-known server data of one user (`key` = `<userId>:<name>`), shown offline with its date. */
export type SnapshotRow = { key: string; userId: string; name: string; json: string; savedAt: number }

/** Something the user should know about a sync that already happened (e.g. a local edit lost to the server). */
export type NoticeRow = { id?: number; userId: string; type: 'conflict'; sessionId: string; at: number }

/**
 * Local database. Versioned: to change a table, add a `version(n + 1)` with the new `stores` and an
 * `upgrade()` that rewrites old rows; never edit a released version. Everything in here is either a
 * cache (snapshots) or a queue (outbox), and every row carries its `userId`.
 */
export class PracticeDb extends Dexie {
  outbox!: Table<OutboxRow, number>
  snapshots!: Table<SnapshotRow, string>
  notices!: Table<NoticeRow, number>

  constructor(name: string = DB_NAME) {
    super(name)
    this.version(1).stores({
      outbox: '++seq, &[userId+clientId], userId, [userId+status]',
      snapshots: '&key, userId',
      notices: '++id, userId',
    })
  }
}

export const USER_TABLES = ['outbox', 'snapshots', 'notices'] as const

/**
 * Opens the database; if it cannot be opened (corrupt files, a newer schema written by another build, a
 * blocked upgrade) it is deleted and created again. Losing a cache is better than a bricked app. Throws when
 * IndexedDB is not usable at all (the caller then runs without the offline layer).
 */
export async function openDb(name: string = DB_NAME): Promise<PracticeDb> {
  const attempt = async () => {
    const db = new PracticeDb(name)
    await db.open()
    return db
  }
  try {
    return await attempt()
  } catch {
    await Dexie.delete(name)
    return await attempt()
  }
}

let shared: Promise<PracticeDb | null> | undefined

/** The browser-wide instance, or `null` when IndexedDB is unavailable (private mode, blocked, SSR). */
export function getDb(): Promise<PracticeDb | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null)
  shared ??= openDb().catch(() => null)
  return shared
}

/** Test hook: forget the shared instance. */
export function resetSharedDb(): void {
  shared = undefined
}
