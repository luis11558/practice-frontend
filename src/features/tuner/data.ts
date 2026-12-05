import type { SupabaseClient } from '@supabase/supabase-js'
import { clampA4, DEFAULT_A4, type NoteNaming } from '@/lib/tuner/notes'
import { parseTuningRow, sortTunings, type Tuning } from '@/lib/tuner/tunings'

export type TunerInstrument = { id: string; name: string; isPrimary: boolean; tunings: Tuning[] }

export type TunerData = {
  userId: string
  a4Hz: number
  naming: NoteNaming
  keepScreenAwake: boolean
  instruments: TunerInstrument[]
  /** Preferences or instruments could not be read: the tuner works in chromatic mode with defaults. */
  loadFailed: boolean
}

type InstrumentJoin = { id: string; name: string }

/**
 * Own preferences, own instruments and the tunings of those instruments (catalog + own), all under RLS.
 * A read error never blocks the tuner (it is client-side audio): it falls back to defaults and says so.
 */
export async function loadTunerData(supabase: SupabaseClient, userId: string): Promise<TunerData> {
  const [preferences, mine, tunings] = await Promise.all([
    supabase
      .from('practice_preferences')
      .select('tuner_a4_hz, note_naming, keep_screen_awake')
      .eq('user_id', userId)
      .single(),
    supabase.from('user_instruments').select('is_primary, instruments(id, name)').eq('user_id', userId),
    supabase.from('tunings').select('id, instrument_id, owner_id, name, midi_notes, is_default'),
  ])

  const pref = preferences.error
    ? null
    : (preferences.data as { tuner_a4_hz: number | string; note_naming: string; keep_screen_awake: boolean })
  const rows = (mine.error ? [] : (mine.data ?? [])) as unknown as {
    is_primary: boolean
    instruments: InstrumentJoin | InstrumentJoin[] | null
  }[]
  const byInstrument = new Map<string, Tuning[]>()
  for (const raw of tunings.error ? [] : (tunings.data ?? [])) {
    const parsed = parseTuningRow(raw, userId)
    if (!parsed) continue
    const { instrumentId, ...tuning } = parsed
    byInstrument.set(instrumentId, [...(byInstrument.get(instrumentId) ?? []), tuning])
  }
  const instruments = rows
    .flatMap((row) => {
      const joined = Array.isArray(row.instruments) ? row.instruments[0] : row.instruments
      return joined
        ? [
            {
              id: joined.id,
              name: joined.name,
              isPrimary: row.is_primary,
              tunings: sortTunings(byInstrument.get(joined.id) ?? []),
            },
          ]
        : []
    })
    .sort((a, b) => Number(b.isPrimary) - Number(a.isPrimary) || a.name.localeCompare(b.name))

  const a4 = pref ? Number(pref.tuner_a4_hz) : DEFAULT_A4
  return {
    userId,
    a4Hz: Number.isFinite(a4) ? clampA4(a4) : DEFAULT_A4,
    naming: pref?.note_naming === 'latin' ? 'latin' : 'english',
    keepScreenAwake: pref?.keep_screen_awake === true,
    instruments,
    loadFailed: Boolean(preferences.error || mine.error || tunings.error),
  }
}
