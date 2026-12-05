import type { CookieOptions } from '@supabase/ssr'

/**
 * Whether the request reached us over HTTPS. Vercel terminates TLS, so the app sees `x-forwarded-proto`; the first
 * hop wins (a client cannot make a proxy chain say https when the edge said http). Falls back to the URL protocol.
 */
export function isHttpsRequest(forwardedProto: string | null | undefined, urlProtocol?: string): boolean {
  const first = forwardedProto?.split(',')[0]?.trim().toLowerCase()
  if (first) return first === 'https'
  return urlProtocol === 'https:'
}

/**
 * Adds `Secure` to the auth cookies on HTTPS. Not on plain http: a Secure cookie set over http is dropped by Safari,
 * which would break `next start` on localhost. Note: `@supabase/ssr` cookies are NOT HttpOnly by design (the browser
 * client reads the session to refresh tokens and to subscribe to Realtime), so XSS resistance relies on the CSP.
 */
export function applyCookieSecurity(options: CookieOptions, secure: boolean): CookieOptions {
  return secure ? { ...options, secure: true } : options
}
