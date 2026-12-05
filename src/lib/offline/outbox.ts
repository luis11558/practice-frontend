import type { PracticeDb, OutboxRow } from './db'
import { createBodySchema, updatePayloadSchema, type CreateBody, type OutboxError, type UpdatePayload } from './schemas'

/** A device that is offline for weeks must not fill the disk: past this many queued writes saving is refused. */
export const MAX_OUTBOX_ITEMS = 500

export class OutboxFullError extends Error {
  constructor() {
    super('The offline queue is full')
    this.name = 'OutboxFullError'
  }
}

export type OutboxItem =
  | (Omit<OutboxRow, 'payload' | 'kind'> & { seq: number; kind: 'create'; payload: CreateBody })
  | (Omit<OutboxRow, 'payload' | 'kind'> & { seq: number; kind: 'update'; payload: UpdatePayload })

export type EnqueueResult = 'queued' | 'exists'

function baseRow(userId: string, clientId: string, now: number) {
  return {
    userId,
    clientId,
    status: 'pending' as const,
    attempts: 0,
    createdAt: now,
    lastAttemptAt: null,
    lastError: null,
  }
}

async function insert(db: PracticeDb, row: Omit<OutboxRow, 'seq'>): Promise<EnqueueResult> {
  try {
    return await db.transaction('rw', db.outbox, async () => {
      const exists = await db.outbox.where('[userId+clientId]').equals([row.userId, row.clientId]).count()
      if (exists > 0) return 'exists' as const
      if ((await db.outbox.where('userId').equals(row.userId).count()) >= MAX_OUTBOX_ITEMS) throw new OutboxFullError()
      await db.outbox.add(row)
      return 'queued' as const
    })
  } catch (error) {
    if (error instanceof Error && error.name === 'ConstraintError') return 'exists' // lost a race with another tab
    throw error
  }
}

/** Queues a finished practice. The same `client_id` is never queued twice (a retry of the save is a no-op). */
export async function enqueueCreate(
  db: PracticeDb,
  userId: string,
  body: unknown,
  now: number,
): Promise<EnqueueResult> {
  const payload = createBodySchema.parse(body)
  return insert(db, { ...baseRow(userId, payload.client_id, now), kind: 'create', payload })
}

/** Queues an edit of a session that already exists on the server (`If-Match` = the version it was edited from). */
export async function enqueueUpdate(
  db: PracticeDb,
  userId: string,
  input: unknown,
  now: number,
): Promise<EnqueueResult> {
  const payload = updatePayloadSchema.parse(input)
  return insert(db, { ...baseRow(userId, payload.sessionId, now), kind: 'update', payload })
}

function parseRow(row: OutboxRow): OutboxItem | null {
  if (row.seq === undefined) return null
  if (row.kind === 'create') {
    const parsed = createBodySchema.safeParse(row.payload)
    return parsed.success ? { ...row, seq: row.seq, kind: 'create', payload: parsed.data } : null
  }
  if (row.kind === 'update') {
    const parsed = updatePayloadSchema.safeParse(row.payload)
    return parsed.success ? { ...row, seq: row.seq, kind: 'update', payload: parsed.data } : null
  }
  return null
}

/**
 * The user's queue in the order it was created. Rows that no longer validate (tampered or from an older
 * shape) can never be sent, so they are dropped instead of blocking everything behind them.
 */
export async function listOutbox(db: PracticeDb, userId: string): Promise<OutboxItem[]> {
  const rows = await db.outbox.where('userId').equals(userId).sortBy('seq')
  const items: OutboxItem[] = []
  const broken: number[] = []
  for (const row of rows) {
    const item = parseRow(row)
    if (item) items.push(item)
    else if (row.seq !== undefined) broken.push(row.seq)
  }
  if (broken.length > 0) await db.outbox.bulkDelete(broken)
  return items
}

export async function outboxCounts(db: PracticeDb, userId: string): Promise<{ pending: number; attention: number }> {
  const [pending, attention] = await Promise.all([
    db.outbox.where('[userId+status]').equals([userId, 'pending']).count(),
    db.outbox.where('[userId+status]').equals([userId, 'attention']).count(),
  ])
  return { pending, attention }
}

export async function removeFromOutbox(db: PracticeDb, userId: string, seq: number): Promise<void> {
  const row = await db.outbox.get(seq)
  if (row?.userId === userId) await db.outbox.delete(seq)
}

/** A failed try that will be repeated: counts the attempt and remembers why. */
export async function recordAttempt(db: PracticeDb, seqs: number[], error: OutboxError, now: number): Promise<void> {
  await db.transaction('rw', db.outbox, async () => {
    for (const seq of seqs) {
      const row = await db.outbox.get(seq)
      if (row) await db.outbox.put({ ...row, attempts: row.attempts + 1, lastAttemptAt: now, lastError: error })
    }
  })
}

/** The server refused it for good (validation): it needs the user, so it is never retried automatically. */
export async function markAttention(db: PracticeDb, seq: number, error: OutboxError, now: number): Promise<void> {
  const row = await db.outbox.get(seq)
  if (row)
    await db.outbox.put({
      ...row,
      status: 'attention',
      attempts: row.attempts + 1,
      lastAttemptAt: now,
      lastError: error,
    })
}

/** "Try again" on items that needed attention (all of the user's, or one). */
export async function requeueAttention(db: PracticeDb, userId: string, seq?: number): Promise<number> {
  const rows = await db.outbox.where('[userId+status]').equals([userId, 'attention']).toArray()
  const chosen = rows.filter((row) => seq === undefined || row.seq === seq)
  await db.outbox.bulkPut(chosen.map((row) => ({ ...row, status: 'pending' as const })))
  return chosen.length
}

export async function discardFromOutbox(db: PracticeDb, userId: string, seq: number): Promise<void> {
  await removeFromOutbox(db, userId, seq)
}

export async function addConflictNotice(db: PracticeDb, userId: string, sessionId: string, now: number): Promise<void> {
  await db.notices.add({ userId, type: 'conflict', sessionId, at: now })
}

export async function listNotices(db: PracticeDb, userId: string) {
  return db.notices.where('userId').equals(userId).sortBy('at')
}

export async function dismissNotice(db: PracticeDb, userId: string, id: number): Promise<void> {
  const row = await db.notices.get(id)
  if (row?.userId === userId) await db.notices.delete(id)
}
