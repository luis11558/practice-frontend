import type { SupabaseClient } from '@supabase/supabase-js'
import type { Visibility } from '@/lib/onboarding/rules'
import type { InstrumentRow, NoteNaming, PreferencesView, ProfileView, SettingsView, ThemeValue } from './types'

export type ProfileData = {
  profile: ProfileView
  settings: SettingsView
  preferences: PreferencesView
  instruments: InstrumentRow[]
  primary: string | null
  secondary: string[]
}

/**
 * Everything the profile screen needs, read under RLS as the signed-in user (own profile, settings and
 * preferences; catalog + own custom instruments). Throws on a read error so the error boundary shows it.
 */
export async function loadProfileData(supabase: SupabaseClient, userId: string): Promise<ProfileData> {
  const [profile, settings, preferences, mine, instruments] = await Promise.all([
    supabase
      .from('profiles')
      .select('nickname, display_name, bio, country_code, avatar_path, created_at')
      .eq('id', userId)
      .single(),
    supabase
      .from('user_settings')
      .select('theme, profile_visibility, stats_visibility, searchable')
      .eq('user_id', userId)
      .single(),
    supabase.from('practice_preferences').select('note_naming, tuner_a4_hz').eq('user_id', userId).single(),
    supabase.from('user_instruments').select('instrument_id, is_primary').eq('user_id', userId),
    supabase.from('instruments').select('id, name, family, sort_order, owner_id').order('sort_order').order('name'),
  ])
  const failed = [profile, settings, preferences, mine, instruments].find((result) => result.error)
  if (failed?.error) throw new Error(`profile load failed: ${failed.error.message}`)

  const p = profile.data as {
    nickname: string | null
    display_name: string | null
    bio: string | null
    country_code: string | null
    avatar_path: string | null
    created_at: string
  }
  const s = settings.data as {
    theme: ThemeValue
    profile_visibility: Visibility
    stats_visibility: Visibility
    searchable: boolean
  }
  const pref = preferences.data as { note_naming: NoteNaming; tuner_a4_hz: number | string }
  const owned = (mine.data ?? []) as { instrument_id: string; is_primary: boolean }[]

  return {
    profile: {
      nickname: p.nickname,
      displayName: p.display_name,
      bio: p.bio,
      countryCode: p.country_code,
      avatarPath: p.avatar_path,
      createdAt: p.created_at,
    },
    settings: {
      theme: s.theme,
      profileVisibility: s.profile_visibility,
      statsVisibility: s.stats_visibility,
      searchable: s.searchable,
    },
    preferences: { noteNaming: pref.note_naming, tunerA4Hz: Number(pref.tuner_a4_hz) },
    instruments: (instruments.data ?? []) as InstrumentRow[],
    primary: owned.find((row) => row.is_primary)?.instrument_id ?? null,
    secondary: owned.filter((row) => !row.is_primary).map((row) => row.instrument_id),
  }
}
