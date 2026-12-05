import { createBrowserClient } from '@supabase/ssr'
import { getPublicEnv } from '@/lib/env'
import { SUPABASE_AUTH_COOKIE_NAME } from './config'

/** Browser Supabase client (Auth, Storage uploads, Realtime). Uses the public URL. */
export function createClient() {
  const env = getPublicEnv()
  return createBrowserClient(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, {
    // Secure only on HTTPS (see `applyCookieSecurity`); during prerender there is no `window`.
    cookieOptions: {
      name: SUPABASE_AUTH_COOKIE_NAME,
      secure: typeof window !== 'undefined' && window.location.protocol === 'https:',
    },
  })
}
