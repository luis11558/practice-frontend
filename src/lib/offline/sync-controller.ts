import { backoffDelayMs } from './backoff'
import type { PracticeDb } from './db'
import {
  dismissNotice,
  discardFromOutbox,
  enqueueCreate,
  enqueueUpdate,
  listNotices,
  listOutbox,
  outboxCounts,
  requeueAttention,
  type EnqueueResult,
  type OutboxItem,
} from './outbox'
import type { OutboxError } from './schemas'
import { flushOutbox, type FlushOutcome, type SyncTransport } from './sync-engine'

export type SyncPhase = 'idle' | 'syncing' | 'waiting' | 'auth'

export type SyncReason =
  'start' | 'online' | 'visible' | 'interval' | 'enqueue' | 'manual' | 'reauth' | 'backoff' | 'wake'

export type SyncNotice = { id: number; type: 'conflict'; sessionId: string; at: number }

export type SyncSnapshot = {
  /** The offline layer works (IndexedDB is usable). */
  available: boolean
  online: boolean
  phase: SyncPhase
  pending: number
  attention: number
  items: OutboxItem[]
  notices: SyncNotice[]
  lastSyncedAt: number | null
  nextAttemptAt: number | null
  failures: number
  lastFailure: OutboxError | null
}

export type ChipKind = 'unavailable' | 'offline' | 'syncing' | 'auth' | 'error' | 'pending' | 'synced'

/**
 * What the status chip shows, most urgent first: working → needs sign-in → no connection → failing / needs
 * attention → waiting to be sent → all good.
 */
export function deriveChip(
  snapshot: Pick<SyncSnapshot, 'available' | 'online' | 'phase' | 'pending' | 'attention'>,
): ChipKind {
  if (!snapshot.available) return 'unavailable'
  if (snapshot.phase === 'syncing') return 'syncing'
  if (snapshot.phase === 'auth') return 'auth'
  if (!snapshot.online) return 'offline'
  if (snapshot.phase === 'waiting' || snapshot.attention > 0) return 'error'
  if (snapshot.pending > 0) return 'pending'
  return 'synced'
}

export type SyncControllerDeps = {
  db: PracticeDb | null
  userId: string
  transport: SyncTransport
  isOnline: () => boolean
  now?: () => number
  random?: () => number
  setTimer?: (fn: () => void, ms: number) => unknown
  clearTimer?: (id: unknown) => void
  /** Runs `fn` unless another tab is already flushing (Web Locks). Defaults to "always run". */
  withLock?: (fn: () => Promise<FlushOutcome>) => Promise<FlushOutcome | null>
  /** Called after items were created/edited on the server (refresh Home and Stats). */
  onSynced?: (outcome: FlushOutcome) => void
  /** Called after the local queue changed, to tell other tabs. */
  onLocalChange?: () => void
}

export const POLL_MS = 60_000

const BYPASS_BACKOFF: ReadonlySet<SyncReason> = new Set(['online', 'manual', 'reauth', 'wake'])

/**
 * Drives the outbox: when to try, how long to wait after a failure, and what state to show. All time and
 * I/O is injected so the state machine is tested with fake timers and an in-memory database.
 */
export class SyncController {
  private readonly deps: SyncControllerDeps
  private readonly listeners = new Set<() => void>()
  private snapshot: SyncSnapshot
  private timer: unknown = null
  private poll: unknown = null
  private rerun = false
  private stopped = false

  constructor(deps: SyncControllerDeps) {
    this.deps = deps
    this.snapshot = {
      available: deps.db !== null,
      online: deps.isOnline(),
      phase: 'idle',
      pending: 0,
      attention: 0,
      items: [],
      notices: [],
      lastSyncedAt: null,
      nextAttemptAt: null,
      failures: 0,
      lastFailure: null,
    }
  }

  private now = () => (this.deps.now ?? Date.now)()
  private setTimer = (fn: () => void, ms: number) => (this.deps.setTimer ?? ((f, m) => setTimeout(f, m)))(fn, ms)
  private clearTimer = (id: unknown) => (this.deps.clearTimer ?? ((i) => clearTimeout(i as number)))(id)

  getSnapshot = (): SyncSnapshot => this.snapshot

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  private set(patch: Partial<SyncSnapshot>) {
    this.snapshot = { ...this.snapshot, ...patch }
    for (const listener of this.listeners) listener()
  }

  /** Re-reads the queue (after a local change here or in another tab). */
  refresh = async (): Promise<void> => {
    const { db, userId } = this.deps
    if (!db) return
    try {
      const [counts, items, notices] = await Promise.all([
        outboxCounts(db, userId),
        listOutbox(db, userId),
        listNotices(db, userId),
      ])
      this.set({
        pending: counts.pending,
        attention: counts.attention,
        items,
        notices: notices.flatMap((n) =>
          n.id === undefined ? [] : [{ id: n.id, type: n.type, sessionId: n.sessionId, at: n.at }],
        ),
      })
    } catch {
      this.set({ available: false })
    }
  }

  async start(): Promise<void> {
    this.stopped = false
    await this.refresh()
    this.poll = this.setTimerRepeating()
    await this.trigger('start')
  }

  private setTimerRepeating(): unknown {
    const tick = () => {
      if (this.stopped) return
      if (this.snapshot.pending > 0) void this.trigger('interval')
      this.poll = this.setTimer(tick, POLL_MS)
    }
    return this.setTimer(tick, POLL_MS)
  }

  stop(): void {
    this.stopped = true
    if (this.timer !== null) this.clearTimer(this.timer)
    if (this.poll !== null) this.clearTimer(this.poll)
    this.timer = null
    this.poll = null
  }

  setOnline(online: boolean): void {
    if (online === this.snapshot.online) return
    this.set({ online })
    if (online) void this.trigger('online')
  }

  /** Stores a finished practice locally and tries to send it. Throws if it cannot be stored (the caller keeps it). */
  async enqueue(body: unknown): Promise<EnqueueResult> {
    const { db, userId } = this.deps
    if (!db) throw new Error('Offline storage is unavailable')
    const result = await enqueueCreate(db, userId, body, this.now())
    await this.refresh()
    this.deps.onLocalChange?.()
    void this.trigger('enqueue')
    return result
  }

  async enqueueEdit(input: unknown): Promise<EnqueueResult> {
    const { db, userId } = this.deps
    if (!db) throw new Error('Offline storage is unavailable')
    const result = await enqueueUpdate(db, userId, input, this.now())
    await this.refresh()
    this.deps.onLocalChange?.()
    void this.trigger('enqueue')
    return result
  }

  /** "Try again" for items that needed attention. */
  async retryAttention(seq?: number): Promise<void> {
    const { db, userId } = this.deps
    if (!db) return
    await requeueAttention(db, userId, seq)
    await this.refresh()
    this.deps.onLocalChange?.()
    await this.trigger('manual')
  }

  async discard(seq: number): Promise<void> {
    const { db, userId } = this.deps
    if (!db) return
    await discardFromOutbox(db, userId, seq)
    await this.refresh()
    this.deps.onLocalChange?.()
  }

  async dismiss(noticeId: number): Promise<void> {
    const { db, userId } = this.deps
    if (!db) return
    await dismissNotice(db, userId, noticeId)
    await this.refresh()
  }

  async trigger(reason: SyncReason): Promise<void> {
    if (this.stopped && reason !== 'start') return
    if (!this.deps.db) return
    if (!this.deps.isOnline()) {
      if (this.snapshot.online) this.set({ online: false })
      return
    }
    if (!this.snapshot.online) this.set({ online: true })
    if (this.snapshot.phase === 'syncing') {
      this.rerun = true
      return
    }
    if (!BYPASS_BACKOFF.has(reason)) {
      if (this.snapshot.phase === 'auth') return
      const next = this.snapshot.nextAttemptAt
      if (next !== null && this.now() < next) return
    }
    if (this.snapshot.pending === 0) {
      await this.refresh()
      if (this.snapshot.pending === 0) {
        if (this.snapshot.phase !== 'idle') this.set({ phase: 'idle', nextAttemptAt: null, failures: 0 })
        return
      }
    }
    await this.run()
  }

  private async run(): Promise<void> {
    const { db, userId, transport } = this.deps
    if (!db) return
    if (this.timer !== null) {
      this.clearTimer(this.timer)
      this.timer = null
    }
    this.set({ phase: 'syncing', nextAttemptAt: null })
    let outcome: FlushOutcome | null
    try {
      const flush = () => flushOutbox({ db, userId, transport, now: () => this.now() })
      outcome = await (this.deps.withLock ? this.deps.withLock(flush) : flush())
    } catch (error) {
      outcome = {
        created: 0,
        duplicates: 0,
        rejected: 0,
        conflicts: 0,
        retry: true,
        auth: false,
        failure: { code: 'LOCAL_ERROR', message: error instanceof Error ? error.message.slice(0, 300) : 'Local error' },
      }
    }
    await this.refresh()

    if (outcome === null) {
      // another tab holds the lock and is flushing: its result reaches us through `onLocalChange`
      this.set({ phase: 'idle' })
    } else if (outcome.auth) {
      this.set({ phase: 'auth', nextAttemptAt: null, lastFailure: outcome.failure })
    } else if (outcome.retry) {
      const failures = this.snapshot.failures + 1
      const delay = backoffDelayMs(failures, this.deps.random)
      const nextAttemptAt = this.now() + delay
      this.set({ phase: 'waiting', failures, nextAttemptAt, lastFailure: outcome.failure })
      this.timer = this.setTimer(() => {
        this.timer = null
        void this.trigger('backoff')
      }, delay)
    } else {
      const synced = outcome.created + outcome.duplicates > 0
      this.set({
        phase: 'idle',
        failures: 0,
        nextAttemptAt: null,
        lastFailure: null,
        ...(synced ? { lastSyncedAt: this.now() } : {}),
      })
    }
    if (outcome && (outcome.created > 0 || outcome.conflicts > 0)) this.deps.onSynced?.(outcome)
    if (outcome && outcome.created + outcome.duplicates + outcome.rejected + outcome.conflicts > 0)
      this.deps.onLocalChange?.()

    if (this.rerun) {
      this.rerun = false
      if (this.snapshot.phase === 'idle') void this.trigger('enqueue')
    }
  }
}
