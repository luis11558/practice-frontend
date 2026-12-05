'use client'

import { CloudOff, RefreshCw, TriangleAlert, Check, Clock, LogIn, DatabaseZap } from 'lucide-react'
import { useFormatter, useTranslations } from 'next-intl'
import { useEffect, useId, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { formatShortDuration } from '@/lib/practice/format'
import { deriveChip, type ChipKind, type SyncSnapshot } from '@/lib/offline/sync-controller'
import { cn } from '@/lib/utils'
import { useOffline } from '../context'

const ICONS = {
  unavailable: DatabaseZap,
  offline: CloudOff,
  syncing: RefreshCw,
  auth: LogIn,
  error: TriangleAlert,
  pending: Clock,
  synced: Check,
} as const

const TONE: Record<ChipKind, string> = {
  unavailable: 'text-text-muted',
  offline: 'text-warning',
  syncing: 'text-capri-dark',
  auth: 'text-warning',
  error: 'text-danger',
  pending: 'text-warning',
  synced: 'text-success',
}

const KNOWN_REASONS = ['VALIDATION_ERROR', 'INSTRUMENT_NOT_ALLOWED', 'SESSION_IN_FUTURE', 'SESSION_INVALID'] as const
type KnownReason = (typeof KNOWN_REASONS)[number]
const isKnownReason = (code: string): code is KnownReason => (KNOWN_REASONS as readonly string[]).includes(code)

function useChipLabel(kind: ChipKind, snapshot: Pick<SyncSnapshot, 'pending' | 'attention'>) {
  const t = useTranslations('offline.chip')
  const count = snapshot.pending + snapshot.attention
  switch (kind) {
    case 'offline':
      return count > 0 ? t('offlinePending', { count }) : t('offline')
    case 'syncing':
      return t('syncing', { count: Math.max(snapshot.pending, 1) })
    case 'error':
      return snapshot.attention > 0
        ? t('attention', { count: snapshot.attention })
        : t('retrying', { count: snapshot.pending })
    case 'pending':
      return t('pending', { count: snapshot.pending })
    default:
      return t(kind)
  }
}

/**
 * Sync status in the app shell: online/offline, how many practices wait on this device, syncing, errors with retry.
 * The button opens a small panel with the queue and the actions. Status changes are announced politely (only on change).
 */
export function SyncChip() {
  const offline = useOffline()
  const t = useTranslations('offline')
  const format = useFormatter()
  const panelId = useId()
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const snapshot = offline?.snapshot
  const kind = snapshot ? deriveChip(snapshot) : 'synced'
  const label = useChipLabel(kind, snapshot ?? { pending: 0, attention: 0 })

  // Polite announcement only when the state actually changes (never on first render, never per tick).
  const [announcement, setAnnouncement] = useState('')
  const previous = useRef<string | null>(null)
  useEffect(() => {
    if (!snapshot) return
    const marker = `${kind}:${snapshot.pending}:${snapshot.attention}`
    if (previous.current !== null && previous.current !== marker) setAnnouncement(label)
    previous.current = marker
  }, [kind, snapshot, label])

  useEffect(() => {
    if (!open) return
    const onKeyDown = ({ key }: KeyboardEvent) => {
      if (key === 'Escape') setOpen(false)
    }
    const onPointer = (event: PointerEvent) => {
      if (root.current && !root.current.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener('keydown', onKeyDown)
    document.addEventListener('pointerdown', onPointer)
    return () => {
      document.removeEventListener('keydown', onKeyDown)
      document.removeEventListener('pointerdown', onPointer)
    }
  }, [open])

  if (!offline || !snapshot) return null
  const Icon = ICONS[kind]
  const { controller } = offline
  const canSync = snapshot.online && (snapshot.pending > 0 || snapshot.attention > 0 || snapshot.phase === 'auth')

  return (
    <div ref={root} className="relative">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((value) => !value)}
        className="inline-flex min-h-11 items-center gap-2 rounded-full border border-border bg-surface px-3.5 text-sm font-medium transition-colors hover:bg-surface-2 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none motion-reduce:transition-none"
      >
        <Icon
          aria-hidden="true"
          className={cn('size-4 shrink-0', TONE[kind], kind === 'syncing' && 'animate-spin motion-reduce:animate-none')}
        />
        <span>{label}</span>
      </button>
      <p role="status" aria-live="polite" className="sr-only">
        {announcement}
      </p>

      {open ? (
        <div
          id={panelId}
          role="region"
          aria-label={t('panel.title')}
          className="absolute top-full right-0 z-50 mt-2 w-[min(22rem,calc(100vw-2rem))] rounded-card border border-border bg-surface p-4 shadow-card"
        >
          <p className="text-sm font-semibold">{t(`panel.state.${kind}`)}</p>
          {snapshot.lastSyncedAt ? (
            <p className="mt-1 text-xs text-text-muted">
              {t('panel.lastSync', {
                date: format.dateTime(new Date(snapshot.lastSyncedAt), { dateStyle: 'medium', timeStyle: 'short' }),
              })}
            </p>
          ) : null}
          {snapshot.phase === 'waiting' && snapshot.nextAttemptAt ? (
            <p className="mt-1 text-xs text-text-muted">
              {t('panel.nextTry', { time: format.dateTime(new Date(snapshot.nextAttemptAt), { timeStyle: 'medium' }) })}
            </p>
          ) : null}

          {snapshot.items.length > 0 ? (
            <ul className="mt-3 flex flex-col gap-2">
              {snapshot.items.map((item) => (
                <li key={item.seq} className="rounded-lg bg-surface-2 p-2.5 text-sm">
                  <p className="font-medium">
                    {item.kind === 'create'
                      ? t('panel.itemCreate', {
                          date: format.dateTime(new Date(item.payload.started_at), {
                            dateStyle: 'medium',
                            timeStyle: 'short',
                          }),
                          duration: formatShortDuration(item.payload.duration_seconds),
                        })
                      : t('panel.itemUpdate')}
                  </p>
                  {item.status === 'attention' ? (
                    <>
                      <p className="mt-1 text-xs text-danger">
                        {item.lastError && isKnownReason(item.lastError.code)
                          ? t(`panel.reasons.${item.lastError.code}`)
                          : t('panel.reasons.OTHER')}
                      </p>
                      <div className="mt-2 flex flex-wrap gap-2">
                        <Button
                          variant="outline"
                          className="min-h-11"
                          onClick={() => void controller.retryAttention(item.seq)}
                        >
                          {t('panel.retry')}
                        </Button>
                        <Button variant="ghost" className="min-h-11" onClick={() => void controller.discard(item.seq)}>
                          {t('panel.discard')}
                        </Button>
                      </div>
                    </>
                  ) : (
                    <p className="mt-0.5 text-xs text-text-muted">{t('panel.waiting')}</p>
                  )}
                </li>
              ))}
            </ul>
          ) : null}

          {snapshot.notices.map((notice) => (
            <div key={notice.id} className="mt-3 rounded-lg bg-accent p-2.5 text-sm">
              <p>{t('panel.conflict')}</p>
              <Button variant="ghost" className="mt-1 min-h-11" onClick={() => void controller.dismiss(notice.id)}>
                {t('panel.dismiss')}
              </Button>
            </div>
          ))}

          <div className="mt-3 flex flex-wrap gap-2">
            <Button
              className="min-h-11"
              disabled={!canSync || snapshot.phase === 'syncing'}
              onClick={() => void controller.trigger('manual')}
            >
              {t('panel.syncNow')}
            </Button>
          </div>
          {!snapshot.online ? <p className="mt-2 text-xs text-text-muted">{t('panel.offlineHint')}</p> : null}
        </div>
      ) : null}
    </div>
  )
}
