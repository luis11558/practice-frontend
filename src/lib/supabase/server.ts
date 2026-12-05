import { createServerClient } from '@supabase/ssr'
import { cookies, headers } from 'next/headers'
import { getPublicEnv, getServerEnv } from '@/lib/env'
import { applyCookieSecurity, isHttpsRequest } from './cookies'
import { resolveServerSupabaseUrl, SUPABASE_AUTH_COOKIE_NAME } from './config'
import { applySessionMode, SESSION_MODE_COOKIE } from './session-mode'

/**
 * Supabase client for Server Components, Server Actions and Route Handlers.
 * `sessionMode` overrides the stored marker; only the login action passes it (the marker cookie it sets
 * is not yet visible to the client it is about to use).
 */
export async function createClient(options: { sessionMode?: string | undefined } = {}) {
  const publicEnv = getPublicEnv()
  const cookieStore = await cookies()
  const isHttps = isHttpsRequest((await headers()).get('x-forwarded-proto'))

  return createServerClient(
    resolveServerSupabaseUrl({ ...publicEnv, ...getServerEnv() }),
    publicEnv.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    {
      cookieOptions: { name: SUPABASE_AUTH_COOKIE_NAME },
      cookies: {
        getAll: () => cookieStore.getAll(),
        setAll: (cookiesToSet) => {
          try {
            const mode = options.sessionMode ?? cookieStore.get(SESSION_MODE_COOKIE)?.value
            for (const { name, value, options } of cookiesToSet)
              cookieStore.set(name, value, applyCookieSecurity(applySessionMode(options, mode), isHttps))
          } catch {
            // Called from a Server Component: cookies are read-only there. `proxy.ts` refreshes the session.
          }
        },
      },
    },
  )
}
