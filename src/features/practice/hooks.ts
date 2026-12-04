'use client'

import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import type { ActiveSession } from '@/lib/practice/session'
import {
  ACTIVE_EVENT,
  clearActiveSession,
  parseActiveSession,
  readRawActiveSession,
  writeActiveSession,
} from '@/lib/practice/storage'

function subscribe(onChange: () => void) {
  window.addEventListener('storage', onChange) // other tabs
  window.addEventListener(ACTIVE_EVENT, onChange) // this tab
  return () => {
    window.removeEventListener('storage', onChange)
    window.removeEventListener(ACTIVE_EVENT, onChange)
  }
}

/**
 * The device's active practice, backed by localStorage so a reload (or a second tab) sees the same state.
 * `undefined` during hydration, `null` when there is none. `commit(null)` clears it.
 */
export function useActiveSession(): {
  session: ActiveSession | null | undefined
  commit: (next: ActiveSession | null) => void
} {
  const raw = useSyncExternalStore<string | null | undefined>(subscribe, readRawActiveSession, () => undefined)
  const session = useMemo(() => (raw === undefined ? undefined : parseActiveSession(raw)), [raw])
  const commit = useCallback((next: ActiveSession | null) => {
    if (next === null) clearActiveSession()
    else writeActiveSession(next, Date.now())
  }, [])
  return { session, commit }
}

/**
 * Re-renders about 4 times a second while `active`, and immediately when the tab becomes visible again. The
 * rendered value is only a view: elapsed time is always recomputed from timestamps.
 */
export function useNow(active: boolean, intervalMs = 250): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!active) return
    const refresh = () => setNow(Date.now())
    const id = window.setInterval(refresh, intervalMs)
    document.addEventListener('visibilitychange', refresh)
    window.addEventListener('focus', refresh)
    window.addEventListener('pageshow', refresh)
    return () => {
      window.clearInterval(id)
      document.removeEventListener('visibilitychange', refresh)
      window.removeEventListener('focus', refresh)
      window.removeEventListener('pageshow', refresh)
    }
  }, [active, intervalMs])
  return now
}

/** Keeps the screen on while `enabled`. No-op where the Wake Lock API does not exist. Re-acquired on return. */
export function useWakeLock(enabled: boolean): void {
  useEffect(() => {
    if (!enabled || !('wakeLock' in navigator)) return
    let lock: WakeLockSentinel | null = null
    let cancelled = false
    const acquire = async () => {
      if (document.visibilityState !== 'visible') return
      try {
        const next = await navigator.wakeLock.request('screen')
        if (cancelled) await next.release()
        else lock = next
      } catch {
        // denied (battery saver) or not allowed: practising still works
      }
    }
    void acquire()
    const onVisible = () => {
      if (document.visibilityState === 'visible' && (!lock || lock.released)) void acquire()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      cancelled = true
      document.removeEventListener('visibilitychange', onVisible)
      void lock?.release().catch(() => undefined)
    }
  }, [enabled])
}

/** Native "leave site?" prompt while a practice is running. */
export function useBeforeUnloadGuard(enabled: boolean): void {
  useEffect(() => {
    if (!enabled) return
    const handler = (event: BeforeUnloadEvent) => {
      event.preventDefault()
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', handler)
    return () => window.removeEventListener('beforeunload', handler)
  }, [enabled])
}
