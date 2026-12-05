import { MAX_TUNING_NOTES, parseNoteList } from './notes'

export type Tuning = { id: string; name: string; midiNotes: number[]; isDefault: boolean; custom: boolean }

export const MAX_TUNING_NAME = 60

/** One `tunings` row (catalog or own) to a `Tuning`, or `null` if it is malformed. Empty notes = chromatic. */
export function parseTuningRow(row: unknown, userId: string): (Tuning & { instrumentId: string }) | null {
  if (typeof row !== 'object' || row === null) return null
  const r = row as Record<string, unknown>
  if (typeof r.id !== 'string' || typeof r.instrument_id !== 'string' || typeof r.name !== 'string') return null
  if (!Array.isArray(r.midi_notes) || r.midi_notes.length > MAX_TUNING_NOTES) return null
  const notes = r.midi_notes
  if (!notes.every((n) => typeof n === 'number' && Number.isInteger(n) && n >= 0 && n <= 127)) return null
  return {
    id: r.id,
    instrumentId: r.instrument_id,
    name: r.name,
    midiNotes: notes as number[],
    isDefault: r.is_default === true,
    custom: r.owner_id === userId,
  }
}

/** System default first, then the rest by name, own tunings last. */
export function sortTunings(tunings: readonly Tuning[]): Tuning[] {
  return [...tunings].sort(
    (a, b) =>
      Number(a.custom) - Number(b.custom) || Number(b.isDefault) - Number(a.isDefault) || a.name.localeCompare(b.name),
  )
}

export type CustomTuningError = 'name' | 'notes'

/** Validates the custom-tuning form. Notes are 1..12 note names (English or Latin, e.g. "D2 A2 D3 G3"). */
export function validateCustomTuning(
  name: string,
  notesText: string,
): { ok: true; name: string; midiNotes: number[] } | { ok: false; errors: CustomTuningError[] } {
  const trimmed = name.trim()
  const midiNotes = parseNoteList(notesText)
  const errors: CustomTuningError[] = []
  if (trimmed.length < 1 || trimmed.length > MAX_TUNING_NAME) errors.push('name')
  if (!midiNotes) errors.push('notes')
  if (errors.length > 0 || !midiNotes) return { ok: false, errors }
  return { ok: true, name: trimmed, midiNotes }
}
