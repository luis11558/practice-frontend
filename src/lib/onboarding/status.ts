import type { SupabaseClient } from '@supabase/supabase-js'

/**
 * Whether the signed-in user already finished onboarding (`profiles.onboarding_completed_at`, own row via RLS).
 * UX routing only, NOT a security boundary: the column is user-writable (verified in T4.1a). Fails open to
 * `true` on a read error so a transient DB problem never traps users in a redirect loop.
 */
export async function isOnboardingComplete(supabase: SupabaseClient): Promise<boolean> {
  const { data, error } = await supabase.from('profiles').select('onboarding_completed_at').maybeSingle()
  if (error || !data) return true
  return data.onboarding_completed_at !== null
}
