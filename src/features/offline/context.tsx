'use client'

import { persistQueryClient } from '@tanstack/react-query-persist-client'
import { useQueryClient } from '@tanstack/react-query'
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react'
import { useOnlineStatus } from './hooks'
import { createApiClient } from '@/lib/api/client'
import { ApiError } from '@/lib/api/errors'
import { getPublicEnv } from '@/lib/env'
import { tokenSubject } from '@/lib/offline/classify'
import { browserWipeDeps } from '@/lib/offline/browser'
import { getDb, type PracticeDb } from '@/lib/offline/db'
import {
  createDexiePersister,
  QUERY_CACHE_MAX_AGE_MS,
  QUERY_CACHE_VERSION,
  shouldPersistQuery,
} from '@/lib/offline/query-persist'
import { ensureUserScope, WIPE_CHANNEL, wipeAllUserData } from '@/lib/offline/scope'
import type { InstallView } from '@/lib/offline/install'
import { installStore, requestPersistentStorage } from '@/lib/offline/install-store'
import type { UpdatePayload } from '@/lib/offline/schemas'
import { registerServiceWorker, shouldRegisterServiceWorker } from '@/lib/offline/sw-register'
import { BACKGROUND_SYNC_TAG, SW_MESSAGES } from '@/lib/offline/sw-policy'
import { SyncController, type SyncSnapshot } from '@/lib/offline/sync-controller'
import { createClient } from '@/lib/supabase/client'

export type OfflineContextValue = {
  /** The account the offline data belongs to: verified from the JWT claims on the server (or the last one, offline). */
  userId: string
  /** The device is cleared of other accounts' data; reading/writing snapshots is safe. */
  ready: boolean
  db: PracticeDb | null
  controller: SyncController
  snapshot: SyncSnapshot
  online: boolean
  update: { ready: boolean; apply: () => void }
  install: { view: InstallView; prompt: () => Promise<void>; dismiss: () => void }
  /** Logout and account switch: removes everything this device holds about the user. */
  wipe: () => Promise<void>
}

export const OfflineContext = createContext<OfflineContextValue | null>(null)

/** `null` outside the provider (auth screens, tests): callers then behave as plain online components. */
export function useOffline(): OfflineContextValue | null {
  return useContext(OfflineContext)
}

const IDLE_SNAPSHOT: SyncSnapshot = {
  available: true,
  online: true,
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

function currentlyOnline(): boolean {
  return typeof navigator === 'undefined' ? true : navigator.onLine
}

const readSnapshot = (c: SyncController) => c.getSnapshot()

function useStore<T>(controller: SyncController | null, read: (c: SyncController) => T, fallback: T): T {
  const [value, setValue] = useState<T>(() => (controller ? read(controller) : fallback))
  useEffect(() => {
    if (!controller) return
    const update = () => setValue(read(controller))
    update()
    return controller.subscribe(update)
  }, [controller, read])
  return controller ? value : fallback
}

/**
 * Per-user offline layer for the signed-in app: scopes local data to the verified account (wiping it on an account
 * switch), persists the user's read models, runs the sync engine, registers the service worker and exposes the
 * install prompt. Renders its children immediately; everything here is progressive enhancement.
 */
export function OfflineProvider({ userId, children }: { userId: string; children: ReactNode }) {
  const queryClient = useQueryClient()
  const [db, setDb] = useState<PracticeDb | null>(null)
  const [ready, setReady] = useState(false)
  const [controller, setController] = useState<SyncController | null>(null)
  const online = useOnlineStatus()
  const [updateApply, setUpdateApply] = useState<(() => void) | null>(null)
  const installViewNow = useSyncExternalStore(
    installStore.subscribe,
    installStore.getSnapshot,
    installStore.getServerSnapshot,
  )
  const channel = useRef<BroadcastChannel | null>(null)
  const stopPersist = useRef<(() => void) | null>(null)

  const wipe = useCallback(async () => {
    controller?.stop()
    stopPersist.current?.() // otherwise clearing the query client would be persisted right back
    await wipeAllUserData(browserWipeDeps(db, () => queryClient.clear()))
    try {
      channel.current?.postMessage({ type: 'wiped' })
    } catch {
      // no other tab listening
    }
  }, [controller, db, queryClient])

  // 1. Scope the device to this account, then persist its query cache and start the sync engine.
  useEffect(() => {
    let cancelled = false
    let stop: (() => void) | undefined
    void (async () => {
      const opened = await getDb()
      await ensureUserScope(
        userId,
        browserWipeDeps(opened, () => queryClient.clear()),
      )
      if (cancelled) return
      setDb(opened)
      setReady(true)

      let unsubscribePersist: (() => void) | undefined
      if (opened) {
        const [unsubscribe] = persistQueryClient({
          queryClient,
          persister: createDexiePersister(opened, userId),
          maxAge: QUERY_CACHE_MAX_AGE_MS,
          buster: QUERY_CACHE_VERSION,
          dehydrateOptions: { shouldDehydrateQuery: shouldPersistQuery },
        })
        unsubscribePersist = unsubscribe
        stopPersist.current = unsubscribe
      }

      const api = createApiClient({
        baseUrl: getPublicEnv().NEXT_PUBLIC_API_URL,
        // The queue belongs to `userId`; a token of another account must never send it (it would be stored as theirs).
        getAccessToken: async () => {
          const token = (await createClient().auth.getSession()).data.session?.access_token
          if (tokenSubject(token) !== userId) {
            throw new ApiError({ status: 401, code: 'SESSION_REQUIRED', message: 'Sign in again to sync' })
          }
          return token
        },
      })
      const next = new SyncController({
        db: opened,
        userId,
        isOnline: currentlyOnline,
        transport: {
          sendBatch: (items) => api.post('/v1/sessions/sync', { items }),
          sendUpdate: ({ sessionId, version, changes }: UpdatePayload) =>
            api.patch(`/v1/sessions/${sessionId}`, changes, { headers: { 'if-match': `"${version}"` } }),
        },
        withLock: async (fn) => {
          if (!('locks' in navigator)) return fn()
          // One flush at a time across tabs; a tab that finds it taken skips (the other one is sending).
          return navigator.locks.request('practice-outbox-flush', { ifAvailable: true }, async (lock) =>
            lock ? fn() : null,
          )
        },
        onSynced: () => {
          void queryClient.invalidateQueries({ queryKey: ['dashboard'] })
          void queryClient.invalidateQueries({ queryKey: ['stats'] })
        },
        onLocalChange: () => {
          try {
            channel.current?.postMessage({ type: 'outbox' })
          } catch {
            // no other tab listening
          }
        },
      })
      setController(next)
      void next.start()
      stop = () => {
        next.stop()
        unsubscribePersist?.()
      }
    })()
    return () => {
      cancelled = true
      stop?.()
    }
  }, [userId, queryClient])

  // 2. Connectivity, focus, other tabs and the service worker's wake-up all just ask the controller to try.
  useEffect(() => {
    if (!controller) return
    const goOnline = () => controller.setOnline(true)
    const goOffline = () => controller.setOnline(false)
    const onVisible = () => {
      if (document.visibilityState === 'visible') void controller.trigger('visible')
    }
    const onWorkerMessage = (event: MessageEvent) => {
      if ((event.data as { type?: string } | null)?.type === SW_MESSAGES.syncOutbox) void controller.trigger('wake')
    }
    window.addEventListener('online', goOnline)
    window.addEventListener('offline', goOffline)
    document.addEventListener('visibilitychange', onVisible)
    navigator.serviceWorker?.addEventListener('message', onWorkerMessage)

    channel.current = 'BroadcastChannel' in window ? new BroadcastChannel(WIPE_CHANNEL) : null
    if (channel.current) {
      channel.current.onmessage = (event: MessageEvent) => {
        const type = (event.data as { type?: string } | null)?.type
        if (type === 'outbox') void controller.refresh()
        if (type === 'wiped') {
          queryClient.clear()
          void controller.refresh()
        }
      }
    }

    // A fresh sign-in / token refresh resumes a sync that paused on 401.
    const { data: subscription } = createClient().auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED') void controller.trigger('reauth')
    })

    return () => {
      window.removeEventListener('online', goOnline)
      window.removeEventListener('offline', goOffline)
      document.removeEventListener('visibilitychange', onVisible)
      navigator.serviceWorker?.removeEventListener('message', onWorkerMessage)
      channel.current?.close()
      channel.current = null
      subscription.subscription.unsubscribe()
    }
  }, [controller, queryClient])

  // 3. Service worker (production only) + "new version" toast + Background Sync as an accelerator.
  useEffect(() => {
    if (
      !shouldRegisterServiceWorker({
        production: process.env.NODE_ENV === 'production',
        supported: 'serviceWorker' in navigator,
      })
    )
      return
    let check: (() => void) | undefined
    void registerServiceWorker(navigator.serviceWorker as never, (apply) => setUpdateApply(() => apply))
      .then((result) => {
        check = result.checkForUpdate
      })
      .catch(() => undefined) // a failed registration only means no offline shell
    const onVisible = () => {
      if (document.visibilityState === 'visible') check?.()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [])

  useEffect(() => {
    if (!controller) return
    return controller.subscribe(() => {
      const snap = controller.getSnapshot()
      if (snap.pending === 0 || !('serviceWorker' in navigator)) return
      void navigator.serviceWorker.ready
        .then((registration) =>
          (
            registration as ServiceWorkerRegistration & { sync?: { register(tag: string): Promise<void> } }
          ).sync?.register(BACKGROUND_SYNC_TAG),
        )
        .catch(() => undefined)
    })
  }, [controller])

  // 4. Install prompt (Chromium) and the iOS hint: captured by a store so the one-time event is not missed.
  useEffect(() => {
    const onInstalled = () => {
      installStore.markInstalled()
      void requestPersistentStorage()
    }
    window.addEventListener('beforeinstallprompt', installStore.capture)
    window.addEventListener('appinstalled', onInstalled)
    // Already running as an installed app: ask the browser to keep the outbox safe from eviction.
    if (window.matchMedia('(display-mode: standalone)').matches) void requestPersistentStorage()
    return () => {
      window.removeEventListener('beforeinstallprompt', installStore.capture)
      window.removeEventListener('appinstalled', onInstalled)
    }
  }, [])

  const snapshot = useStore(controller, readSnapshot, IDLE_SNAPSHOT)

  const value = useMemo<OfflineContextValue | null>(() => {
    if (!controller) return null
    return {
      userId,
      ready,
      db,
      controller,
      snapshot,
      online,
      update: { ready: updateApply !== null, apply: () => updateApply?.() },
      install: { view: installViewNow, prompt: installStore.prompt, dismiss: () => installStore.dismiss() },
      wipe,
    }
  }, [controller, userId, ready, db, snapshot, online, updateApply, installViewNow, wipe])

  return <OfflineContext.Provider value={value}>{children}</OfflineContext.Provider>
}
