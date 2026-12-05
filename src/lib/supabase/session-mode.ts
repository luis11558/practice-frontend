import type { CookieOptions } from '@supabase/ssr'

/**
 * Marker for "do not keep me signed in": a browser-session cookie set by the login action when the
 * checkbox is off. While it is `session`, the Supabase auth cookies are written without `maxAge`/`expires`
 * so they die with the browser session. Absent marker = the default persistent session (REQUIREMENTS §5).
 */
export const SESSION_MODE_COOKIE = 'practice-session-mode'
export const SESSION_MODE_VALUE = 'session'

/** Cookie removals (`maxAge: 0`) are left untouched so sign-out still clears the cookies. */
export function applySessionMode(options: CookieOptions, marker: string | undefined): CookieOptions {
  if (marker !== SESSION_MODE_VALUE || options.maxAge === 0) return options
  const rest = { ...options }
  delete rest.maxAge
  delete rest.expires
  return rest
}
