import type { SupabaseClient } from '@supabase/supabase-js'
import { DEFAULT_SETTINGS, parseMetronomeSettings, type MetronomeSettings } from '@/lib/metronome/rules'

export type MetronomeData = {
  userId: string
  settings: MetronomeSettings
  keepScreenAwake: boolean
  /** The saved settings could not be read: the tool works with defaults and says so. */
  loadFailed: boolean
}

/**
 * Own metronome settings, read under RLS. A read error does not block the tool (it is client-side audio): it
 * falls back to defaults and reports `loadFailed`. Corrupt jsonb is repaired by `parseMetronomeSettings`.
 */
export async function loadMetronomeData(supabase: SupabaseClient, userId: string): Promise<MetronomeData> {
  const { data, error } = await supabase
    .from('practice_preferences')
    .select('metronome, keep_screen_awake')
    .eq('user_id', userId)
    .single()
  if (error || !data) return { userId, settings: DEFAULT_SETTINGS, keepScreenAwake: false, loadFailed: true }
  const row = data as { metronome: unknown; keep_screen_awake: boolean }
  return {
    userId,
    settings: parseMetronomeSettings(row.metronome),
    keepScreenAwake: row.keep_screen_awake === true,
    loadFailed: false,
  }
}
