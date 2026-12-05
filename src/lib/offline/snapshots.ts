import type { z } from 'zod'
import type { PracticeDb } from './db'

export type SnapshotName = 'practice' | 'metronome' | 'tuner' | 'profile' | 'query-cache'

/** Bound on what one snapshot may weigh, so a runaway payload cannot fill the user's storage quota. */
export const MAX_SNAPSHOT_CHARS = 2_000_000

const keyOf = (userId: string, name: SnapshotName) => `${userId}:${name}`

/** Stores the last server data of `userId` under `name`. Returns false when it is too big or cannot be written. */
export async function saveSnapshot(
  db: PracticeDb,
  userId: string,
  name: SnapshotName,
  data: unknown,
  now: number,
): Promise<boolean> {
  try {
    const json = JSON.stringify(data)
    if (json.length > MAX_SNAPSHOT_CHARS) return false
    await db.snapshots.put({ key: keyOf(userId, name), userId, name, json, savedAt: now })
    return true
  } catch {
    return false
  }
}

/**
 * Reads a snapshot of `userId` only (the key and the stored `userId` must both match) and validates it.
 * A snapshot that no longer parses is deleted: the screen falls back to its honest "no data" state.
 */
export async function loadSnapshot<S extends z.ZodType>(
  db: PracticeDb,
  userId: string,
  name: SnapshotName,
  schema: S,
): Promise<{ data: z.infer<S>; savedAt: number } | null> {
  try {
    const row = await db.snapshots.get(keyOf(userId, name))
    if (!row || row.userId !== userId) return null
    const parsed = schema.safeParse(JSON.parse(row.json))
    if (parsed.success) return { data: parsed.data, savedAt: row.savedAt }
    await db.snapshots.delete(row.key)
    return null
  } catch {
    return null
  }
}

export async function deleteSnapshot(db: PracticeDb, userId: string, name: SnapshotName): Promise<void> {
  await db.snapshots.delete(keyOf(userId, name))
}
