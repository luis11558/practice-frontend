import { CacheFirst, ExpirationPlugin, Serwist, type PrecacheEntry } from 'serwist'
import {
  BACKGROUND_SYNC_TAG,
  classifyRequest,
  isCacheableResponse,
  OFFLINE_URL,
  staleRuntimeCaches,
  STATIC_CACHE,
  SW_MESSAGES,
} from '@/lib/offline/sw-policy'

// The project compiles with the DOM lib; adding the `webworker` lib would leak service-worker globals into every
// file, so the few worker APIs used here are typed by hand.
type ExtendableEventLike = Event & { waitUntil(promise: Promise<unknown>): void }
type FetchEventLike = Event & { request: Request; respondWith(response: Promise<Response> | Response): void }
type WorkerScope = {
  location: Location
  clients: { matchAll(options: { type: 'window' }): Promise<{ postMessage(message: unknown): void }[]> }
  skipWaiting(): Promise<void>
  addEventListener(type: 'fetch', listener: (event: FetchEventLike) => void): void
  addEventListener(type: 'message', listener: (event: MessageEvent) => void): void
  addEventListener(type: 'activate', listener: (event: ExtendableEventLike) => void): void
  addEventListener(type: 'sync', listener: (event: ExtendableEventLike & { tag?: string }) => void): void
}
const worker = self as unknown as WorkerScope

/**
 * Service worker (doc 05 §1). It serves PUBLIC build output only: the precached app files (JS, CSS, fonts, icons
 * and the `/~offline` shell page) plus a strict allow-list at runtime (`sw-policy.ts`). It never stores API
 * responses, signed-in HTML or RSC payloads: private data for offline use lives in the user's IndexedDB.
 * Updates wait for the user (`skipWaiting` only on the SKIP_WAITING message).
 */
const serwist = new Serwist({
  // The build replaces this exact expression with the precache list (`self.__SW_MANIFEST`).
  precacheEntries: (self as unknown as { __SW_MANIFEST: (PrecacheEntry | string)[] | undefined }).__SW_MANIFEST,
  skipWaiting: false,
  clientsClaim: true,
  navigationPreload: false,
  runtimeCaching: [
    {
      matcher: ({ request, sameOrigin }) =>
        sameOrigin &&
        classifyRequest({
          url: request.url,
          method: request.method,
          mode: request.mode,
          headers: request.headers,
          origin: worker.location.origin,
        }) === 'static',
      handler: new CacheFirst({
        cacheName: STATIC_CACHE,
        plugins: [
          new ExpirationPlugin({ maxEntries: 200, maxAgeSeconds: 30 * 24 * 60 * 60, maxAgeFrom: 'last-used' }),
          { cacheWillUpdate: async ({ response }) => (isCacheableResponse(response) ? response : null) },
        ],
      }),
    },
  ],
})

// Registered before Serwist's own listener: a navigation is network-only, and when the network fails the
// precached `/~offline` page answers (its client code then renders the tool or the cached data for that URL).
worker.addEventListener('fetch', (event) => {
  const { request } = event
  const kind = classifyRequest({
    url: request.url,
    method: request.method,
    mode: request.mode,
    headers: request.headers,
    origin: worker.location.origin,
  })
  if (kind !== 'navigation') return
  event.respondWith(fetch(request).catch(async () => (await serwist.matchPrecache(OFFLINE_URL)) ?? Response.error()))
})

serwist.addEventListeners()

worker.addEventListener('message', (event) => {
  if ((event.data as { type?: string } | null)?.type === SW_MESSAGES.skipWaiting) void worker.skipWaiting()
})

// Old runtime caches (same prefix, other version) are removed once the new worker takes over.
worker.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((names) => Promise.all(staleRuntimeCaches(names).map((name) => caches.delete(name)))),
  )
})

// Background Sync is only an accelerator: the worker has no access token, so it wakes an open tab, which flushes
// the outbox itself. The page also syncs on `online`, on focus, on start and every minute while something is pending.
worker.addEventListener('sync', (event) => {
  if (event.tag !== BACKGROUND_SYNC_TAG) return
  event.waitUntil(
    worker.clients.matchAll({ type: 'window' }).then((clients) => {
      if (clients.length === 0) throw new Error('no open tab to sync from') // the browser retries later
      for (const client of clients) client.postMessage({ type: SW_MESSAGES.syncOutbox })
    }),
  )
})
