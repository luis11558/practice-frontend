import type { SupabaseClient } from '@supabase/supabase-js'
import type { Mode } from '@/lib/practice/session'
import { pickDefaultInstrument, type PracticeInstrument } from '@/lib/practice/instruments'

export type PracticeData = {
  instruments: PracticeInstrument[]
  defaultInstrumentId: string | null
  defaultMode: Mode
  defaultCountdownSeconds: number
  keepScreenAwake: boolean
}

type InstrumentJoin = { id: string; name: string; family: string }

/** Own preferences and own instruments, read under RLS. Throws on a read error so the error boundary shows it. */
export async function loadPracticeData(supabase: SupabaseClient, userId: string): Promise<PracticeData> {
  const [preferences, mine] = await Promise.all([
    supabase
      .from('practice_preferences')
      .select('default_mode, default_countdown_seconds, last_instrument_id, keep_screen_awake')
      .eq('user_id', userId)
      .single(),
    supabase.from('user_instruments').select('is_primary, instruments(id, name, family)').eq('user_id', userId),
  ])
  if (preferences.error) throw new Error(`practice preferences load failed: ${preferences.error.message}`)
  if (mine.error) throw new Error(`practice instruments load failed: ${mine.error.message}`)

  const pref = preferences.data as {
    default_mode: Mode
    default_countdown_seconds: number
    last_instrument_id: string | null
    keep_screen_awake: boolean
  }
  const rows = (mine.data ?? []) as unknown as {
    is_primary: boolean
    instruments: InstrumentJoin | InstrumentJoin[] | null
  }[]
  const instruments = rows
    .flatMap((row) => {
      const joined = Array.isArray(row.instruments) ? row.instruments[0] : row.instruments
      return joined ? [{ id: joined.id, name: joined.name, family: joined.family, isPrimary: row.is_primary }] : []
    })
    .sort((a, b) => Number(b.isPrimary) - Number(a.isPrimary) || a.name.localeCompare(b.name))

  return {
    instruments,
    defaultInstrumentId: pickDefaultInstrument(instruments, pref.last_instrument_id),
    defaultMode: pref.default_mode,
    defaultCountdownSeconds: pref.default_countdown_seconds,
    keepScreenAwake: pref.keep_screen_awake,
  }
}
