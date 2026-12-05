'use client'

import { getPublicEnv } from '@/lib/env'
import { createClient } from '@/lib/supabase/client'
import { createApiClient } from './client'

/** API client for Client Components: public API URL, Bearer token from the Supabase session. */
export function createBrowserApiClient() {
  const supabase = createClient()
  return createApiClient({
    baseUrl: getPublicEnv().NEXT_PUBLIC_API_URL,
    getAccessToken: async () => (await supabase.auth.getSession()).data.session?.access_token,
  })
}
