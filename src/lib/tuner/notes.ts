/** Pure tuner music math. C4 = MIDI 60, A4 = 69 (the convention the seeded tunings use). */

export type NoteNaming = 'english' | 'latin'

export const MIN_A4 = 415
export const MAX_A4 = 466
export const DEFAULT_A4 = 440
/** Within this many cents the note counts as in tune. */
export const IN_TUNE_CENTS = 5

const ENGLISH = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B']
const LATIN = ['Do', 'Do♯', 'Re', 'Re♯', 'Mi', 'Fa', 'Fa♯', 'Sol', 'Sol♯', 'La', 'La♯', 'Si']

export function clampA4(hz: number): number {
  if (!Number.isFinite(hz)) return DEFAULT_A4
  return Math.min(MAX_A4, Math.max(MIN_A4, hz))
}

export function midiToFrequency(midi: number, a4 = DEFAULT_A4): number {
  return a4 * 2 ** ((midi - 69) / 12)
}

export function frequencyToMidi(frequency: number, a4 = DEFAULT_A4): number {
  return 69 + 12 * Math.log2(frequency / a4)
}

export function centsBetween(frequency: number, target: number): number {
  return 1200 * Math.log2(frequency / target)
}

export function noteName(midi: number, naming: NoteNaming): string {
  const index = ((Math.round(midi) % 12) + 12) % 12
  return (naming === 'latin' ? LATIN : ENGLISH)[index] ?? ''
}

export function octaveOf(midi: number): number {
  return Math.floor(Math.round(midi) / 12) - 1
}

/** "A4", "Sol♯3". */
export function noteLabel(midi: number, naming: NoteNaming): string {
  return `${noteName(midi, naming)}${octaveOf(midi)}`
}

export type NoteReading = {
  midi: number
  /** Signed cents from `targetHz` (positive = sharp). */
  cents: number
  frequency: number
  targetHz: number
}

/** Nearest semitone to a frequency (chromatic mode). */
export function chromaticReading(frequency: number, a4 = DEFAULT_A4): NoteReading {
  const midi = Math.round(frequencyToMidi(frequency, a4))
  const targetHz = midiToFrequency(midi, a4)
  return { midi, cents: centsBetween(frequency, targetHz), frequency, targetHz }
}

/** Reading against one specific note (guided mode). */
export function readingAgainst(frequency: number, midi: number, a4 = DEFAULT_A4): NoteReading {
  const targetHz = midiToFrequency(midi, a4)
  return { midi, cents: centsBetween(frequency, targetHz), frequency, targetHz }
}

/** Index of the string closest to the frequency, measured in cents (log distance, not Hz). `-1` if there are none. */
export function nearestString(frequency: number, midiNotes: readonly number[], a4 = DEFAULT_A4): number {
  let best = -1
  let bestDistance = Infinity
  midiNotes.forEach((midi, index) => {
    const distance = Math.abs(centsBetween(frequency, midiToFrequency(midi, a4)))
    if (distance < bestDistance) {
      best = index
      bestDistance = distance
    }
  })
  return best
}

export type TuneState = 'flat' | 'in-tune' | 'sharp'

export function tuneState(cents: number): TuneState {
  if (Math.abs(cents) <= IN_TUNE_CENTS) return 'in-tune'
  return cents < 0 ? 'flat' : 'sharp'
}

/** Rounded, signed text for a cents value: "+14", "-3", "0". */
export function formatCents(cents: number): string {
  const rounded = Math.round(cents)
  return rounded > 0 ? `+${rounded}` : String(rounded === 0 ? 0 : rounded)
}

/** Gauge needle angle in degrees: ±50 cents map to ±60°, clamped so it never leaves the arc. */
export function needleAngle(cents: number): number {
  return Math.min(50, Math.max(-50, cents)) * 1.2
}

// ------------------------------------------------------------------------------------------------- parsing

const SEMITONE: Record<string, number> = {
  c: 0,
  d: 2,
  e: 4,
  f: 5,
  g: 7,
  a: 9,
  b: 11,
  do: 0,
  re: 2,
  mi: 4,
  fa: 5,
  sol: 7,
  la: 9,
  si: 11,
}
const NOTE_PATTERN = /^(do|re|mi|fa|sol|la|si|[a-g])([#♯b♭]?)(-?\d)$/i

/** "D2", "Sol3", "F#4", "Sib3" (English or Latin, ♯/♭ or #/b) to a MIDI number; `null` if it is not a note. */
export function parseNote(text: string): number | null {
  const match = NOTE_PATTERN.exec(text.trim())
  if (!match) return null
  const base = SEMITONE[match[1]!.toLowerCase()]
  if (base === undefined) return null
  const accidental = match[2] === '#' || match[2] === '♯' ? 1 : match[2] === 'b' || match[2] === '♭' ? -1 : 0
  const midi = (Number(match[3]) + 1) * 12 + base + accidental
  return midi >= 0 && midi <= 127 ? midi : null
}

export const MAX_TUNING_NOTES = 12

/** Space/comma separated notes to MIDI numbers, or `null` if any is invalid or the count is out of range. */
export function parseNoteList(text: string): number[] | null {
  const parts = text.split(/[\s,;]+/).filter(Boolean)
  if (parts.length < 1 || parts.length > MAX_TUNING_NOTES) return null
  const notes: number[] = []
  for (const part of parts) {
    const midi = parseNote(part)
    if (midi === null) return null
    notes.push(midi)
  }
  return notes
}
