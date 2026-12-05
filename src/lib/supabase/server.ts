import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import { getPublicEnv, getServerEnv } from '@/lib/env'
import { resolveServerSupabaseUrl, SUPABASE_AUTH_COOKIE_NAME } from './config'

/** Supabase client for Server Components, Server Actions and Route Handlers. */
export async function createClient() {
  const publicEnv = getPublicEnv()
  const cookieStore = await cookies()

  return createServerClient(
    resolveServerSupabaseUrl({ ...publicEnv, ...getServerEnv() }),
    publicEnv.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    {
      cookieOptions: { name: SUPABASE_AUTH_COOKIE_NAME },
      cookies: {
        getAll: () => cookieStore.getAll(),
        setAll: (cookiesToSet) => {
          try {
            for (const { name, value, options } of cookiesToSet) cookieStore.set(name, value, options)
          } catch {
            // Called from a Server Component: cookies are read-only there. `proxy.ts` refreshes the session.
          }
        },
      },
    },
  )
}
