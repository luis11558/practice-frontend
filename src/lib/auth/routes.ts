/** Routes reachable without a session. Everything else is an `(app)` route and requires one. */
/** `/~offline` is the static shell the service worker serves when a navigation fails: no private data, same for everyone. */
const PUBLIC_EXACT = ['/login', '/register', '/forgot-password', '/reset-password', '/~offline']
const PUBLIC_PREFIXES = ['/auth', '/u']

function matchesPrefix(pathname: string, prefix: string): boolean {
  return pathname === prefix || pathname.startsWith(`${prefix}/`)
}

export function isPublicPath(pathname: string): boolean {
  return PUBLIC_EXACT.some((p) => matchesPrefix(pathname, p)) || PUBLIC_PREFIXES.some((p) => matchesPrefix(pathname, p))
}

const SAFE_ORIGIN = 'http://practice.invalid'
// eslint-disable-next-line no-control-regex -- control characters are exactly what we reject
const UNSAFE_CHARS = /[\u0000-\u001f\u007f\s\\]/

/**
 * Only same-origin relative paths are accepted as a post-login target (no open redirects).
 * The URL parser strips tab/CR/LF and treats `\` as `/`, so those are rejected up front and the
 * result is re-checked by resolving it against a fixed origin.
 */
export function sanitizeNext(next: string | null | undefined): string {
  if (!next || !next.startsWith('/') || next.startsWith('//') || UNSAFE_CHARS.test(next)) return '/'
  const url = new URL(next, SAFE_ORIGIN)
  if (url.origin !== SAFE_ORIGIN) return '/'
  // Dot-segment normalization can turn `/..//evil.com` into the path `//evil.com`, which a browser reads as a
  // protocol-relative URL. Check the RESOLVED path, not only the input.
  if (url.pathname.startsWith('//')) return '/'
  return `${url.pathname}${url.search}${url.hash}`
}

export function buildLoginRedirect(pathname: string, search: string): string {
  const target = sanitizeNext(`${pathname}${search}`)
  return target === '/' ? '/login' : `/login?next=${encodeURIComponent(target)}`
}
