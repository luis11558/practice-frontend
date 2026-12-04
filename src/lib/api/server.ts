import { getPublicEnv, getServerEnv } from '@/lib/env'
import { createClient } from '@/lib/supabase/server'
import { createApiClient } from './client'

/** API client for Server Components: internal URL when set (Docker), Bearer token from the cookie session. */
export async function createServerApiClient() {
  const supabase = await createClient()
  const baseUrl = getServerEnv().API_INTERNAL_URL ?? getPublicEnv().NEXT_PUBLIC_API_URL
  return createApiClient({
    baseUrl,
    getAccessToken: async () => (await supabase.auth.getSession()).data.session?.access_token,
  })
}
