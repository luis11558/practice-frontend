import { getPublicEnv, getServerEnv } from '@/lib/env'
import { createClient } from '@/lib/supabase/server'
import { createApiClient } from './client'

/** API client for Server Components: internal URL when set (Docker), Bearer token from the cookie session. */
export async function createServerApiClient() {
  const supabase = await createClient()
  const baseUrl = getServerEnv().API_INTERNAL_URL ?? getPublicEnv().NEXT_PUBLIC_API_URL
  return createApiClient({
    baseUrl,
    // `getSession()` (not `getClaims()`) on purpose: this is the one place that needs the raw access token to
    // send as `Authorization: Bearer`. It is not an identity check: the backend verifies the JWT (JWKS, exp, aud, iss)
    // and `proxy.ts` / the (app) layout verify claims with `getClaims()` before any private page renders.
    getAccessToken: async () => (await supabase.auth.getSession()).data.session?.access_token,
  })
}
