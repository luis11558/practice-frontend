'use client'

import { getPublicEnv } from '@/lib/env'
import { createClient } from '@/lib/supabase/client'
import { createApiClient } from './client'

/** API client for Client Components: public API URL, Bearer token from the Supabase session. */
export function createBrowserApiClient() {
  const supabase = createClient()
  return createApiClient({
    baseUrl: getPublicEnv().NEXT_PUBLIC_API_URL,
    // `getSession()` (not `getClaims()`) on purpose: this is the one place that needs the raw access token to
    // send as `Authorization: Bearer`. It is not an identity check: the backend verifies the JWT (JWKS, exp, aud, iss)
    // and `proxy.ts` / the (app) layout verify claims with `getClaims()` before any private page renders.
    getAccessToken: async () => (await supabase.auth.getSession()).data.session?.access_token,
  })
}
