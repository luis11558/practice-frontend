/**
 * Service worker rules as pure functions (the worker file only wires them to Serwist).
 *
 * Principle (§15, "no guardes información sensible en cachés públicas"): the worker's HTTP cache holds only
 * PUBLIC, versioned build output. API responses, HTML of signed-in pages, RSC payloads, auth endpoints and
 * anything from another origin are never stored; private data lives in the user-scoped IndexedDB instead.
 */

export const CACHE_VERSION = 'v1'
export const RUNTIME_CACHE_PREFIX = 'practice-runtime-'
export const STATIC_CACHE = `${RUNTIME_CACHE_PREFIX}static-${CACHE_VERSION}`
/** Static, public, identical for everyone: precached and served when a navigation fails offline. */
export const OFFLINE_URL = '/~offline'

export type RequestKind = 'static' | 'navigation' | 'network-only'

export type RequestInfo = {
  url: string
  method: string
  mode: string
  /** Value of the `RSC` header, `Next-Router-Prefetch` etc. is checked through `headers`. */
  headers: { get(name: string): string | null }
  /** The worker's own origin. */
  origin: string
}

/** Same-origin GET paths whose responses are public build output. Everything else is `network-only`. */
const STATIC_PREFIXES = ['/_next/static/', '/icons/']

export function isStaticAsset(pathname: string): boolean {
  return STATIC_PREFIXES.some((prefix) => pathname.startsWith(prefix))
}

export function classifyRequest(request: RequestInfo): RequestKind {
  if (request.method !== 'GET') return 'network-only'
  let url: URL
  try {
    url = new URL(request.url)
  } catch {
    return 'network-only'
  }
  if (url.origin !== request.origin) return 'network-only' // API (other origin), Supabase, third parties
  // Next's RSC / prefetch requests carry private page data.
  if (url.searchParams.has('_rsc') || request.headers.get('rsc') !== null) return 'network-only'
  if (request.headers.get('next-router-prefetch') !== null) return 'network-only'
  if (request.mode === 'navigate') return 'navigation'
  if (isStaticAsset(url.pathname)) return 'static'
  return 'network-only'
}

export type ResponseInfo = {
  status: number
  type: string
  headers: { get(name: string): string | null }
}

/**
 * Whether a response may enter a cache: a plain 200 from this origin that does not forbid storing itself.
 * `no-store` and `private` are respected (they mark per-user responses); `Vary: *` is never cacheable.
 */
export function isCacheableResponse(response: ResponseInfo): boolean {
  if (response.status !== 200 || response.type !== 'basic') return false
  const control = (response.headers.get('cache-control') ?? '').toLowerCase()
  if (/\bno-store\b/.test(control) || /\bprivate\b/.test(control)) return false
  if ((response.headers.get('vary') ?? '').split(',').some((v) => v.trim() === '*')) return false
  return true
}

/** Runtime caches of an older build (same prefix, other name) that must go on activate. */
export function staleRuntimeCaches(names: readonly string[], keep: readonly string[] = [STATIC_CACHE]): string[] {
  return names.filter((name) => name.startsWith(RUNTIME_CACHE_PREFIX) && !keep.includes(name))
}

/** Messages the page and the worker exchange. */
export const SW_MESSAGES = {
  skipWaiting: 'SKIP_WAITING',
  syncOutbox: 'SYNC_OUTBOX',
} as const

export const BACKGROUND_SYNC_TAG = 'practice-outbox'
