/**
 * Explicit cookie name used by the browser client, the server client and `proxy.ts`.
 * The default name derives from the Supabase URL, which differs between the browser
 * (`http://localhost:54321`) and the Next server inside Docker (an internal hostname),
 * so the session cookie would not be found on the other side.
 */
export const SUPABASE_AUTH_COOKIE_NAME = 'sb-practice-auth-token'

/** Server-side Supabase URL: the internal one when set (Docker), else the public one. */
export function resolveServerSupabaseUrl(env: {
  NEXT_PUBLIC_SUPABASE_URL: string
  SUPABASE_INTERNAL_URL?: string | undefined
}): string {
  return env.SUPABASE_INTERNAL_URL ?? env.NEXT_PUBLIC_SUPABASE_URL
}
