/** Pure metronome rules: ranges, validation of what is stored, tempo names, tap tempo. No audio, no React. */

export const MIN_BPM = 20
export const MAX_BPM = 300
export const DEFAULT_BPM = 96
export const MIN_BEATS = 1
export const MAX_BEATS = 12

export const LEVELS = ['strong', 'normal', 'soft', 'mute'] as const
export type Level = (typeof LEVELS)[number]
export const SUBDIVISIONS = ['quarter', 'eighth', 'triplet', 'sixteenth'] as const
export type Subdivision = (typeof SUBDIVISIONS)[number]
export const SOUNDS = ['click', 'wood', 'beep'] as const
export type Sound = (typeof SOUNDS)[number]
export type Unit = 4 | 8

export type MetronomeSettings = {
  bpm: number
  beats: number
  unit: Unit
  subdivision: Subdivision
  sound: Sound
  /** 0..100 */
  volume: number
  /** One level per beat, `accents.length === beats`. */
  accents: Level[]
}

/** Ticks per beat for each subdivision. */
export const TICKS_PER_BEAT: Record<Subdivision, number> = { quarter: 1, eighth: 2, triplet: 3, sixteenth: 4 }

export const PRESET_SIGNATURES: readonly { beats: number; unit: Unit }[] = [
  { beats: 2, unit: 4 },
  { beats: 3, unit: 4 },
  { beats: 4, unit: 4 },
  { beats: 5, unit: 4 },
  { beats: 6, unit: 8 },
  { beats: 7, unit: 8 },
]

export function clampBpm(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_BPM
  return Math.min(MAX_BPM, Math.max(MIN_BPM, Math.round(value)))
}

/** Strong on the first beat; compound meters (6/8, 9/8, 12/8) also mark each group of three. */
export function defaultAccents(beats: number, unit: Unit): Level[] {
  const compound = unit === 8 && beats > 3 && beats % 3 === 0
  return Array.from({ length: beats }, (_, i): Level => {
    if (i === 0) return 'strong'
    if (compound) return i % 3 === 0 ? 'normal' : 'soft'
    return 'normal'
  })
}

export const DEFAULT_SETTINGS: MetronomeSettings = {
  bpm: DEFAULT_BPM,
  beats: 4,
  unit: 4,
  subdivision: 'quarter',
  sound: 'click',
  volume: 80,
  accents: defaultAccents(4, 4),
}

/** strong -> normal -> soft -> mute -> strong. */
export function nextLevel(level: Level): Level {
  return LEVELS[(LEVELS.indexOf(level) + 1) % LEVELS.length] ?? 'strong'
}

function isOneOf<T extends string>(list: readonly T[], value: unknown): value is T {
  return typeof value === 'string' && (list as readonly string[]).includes(value)
}

/** Keeps the user's accents when the beat count changes; new beats are `normal`. */
export function resizeAccents(accents: readonly Level[], beats: number, unit: Unit): Level[] {
  if (accents.length === beats) return [...accents]
  if (accents.length === 0) return defaultAccents(beats, unit)
  return Array.from({ length: beats }, (_, i) => accents[i] ?? 'normal')
}

/**
 * Reads `practice_preferences.metronome` (jsonb: anything can be in there). Every field is validated on its own and
 * falls back to its default, so a corrupt or partial value never throws and never yields an out-of-range setting.
 */
export function parseMetronomeSettings(raw: unknown): MetronomeSettings {
  const o: Record<string, unknown> =
    typeof raw === 'object' && raw !== null && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {}
  const d = DEFAULT_SETTINGS
  const bpm = typeof o.bpm === 'number' && Number.isFinite(o.bpm) ? clampBpm(o.bpm) : d.bpm
  const beats =
    typeof o.beats === 'number' && Number.isInteger(o.beats) && o.beats >= MIN_BEATS && o.beats <= MAX_BEATS
      ? o.beats
      : d.beats
  const unit: Unit = o.unit === 8 ? 8 : 4
  const volume =
    typeof o.volume === 'number' && Number.isFinite(o.volume)
      ? Math.min(100, Math.max(0, Math.round(o.volume)))
      : d.volume
  const stored = Array.isArray(o.accents) ? o.accents.filter((x): x is Level => isOneOf(LEVELS, x)) : []
  return {
    bpm,
    beats,
    unit,
    subdivision: isOneOf(SUBDIVISIONS, o.subdivision) ? o.subdivision : d.subdivision,
    sound: isOneOf(SOUNDS, o.sound) ? o.sound : d.sound,
    volume,
    accents: resizeAccents(stored, beats, unit),
  }
}

/** Slider position to a gain: a squared taper, so the lower half of the slider is usable. */
export function volumeToGain(volume: number): number {
  const v = Math.min(100, Math.max(0, volume)) / 100
  return v * v
}

export type TempoName =
  'grave' | 'largo' | 'larghetto' | 'adagio' | 'andante' | 'moderato' | 'allegro' | 'vivace' | 'presto'

export function tempoName(bpm: number): TempoName {
  if (bpm < 40) return 'grave'
  if (bpm < 60) return 'largo'
  if (bpm < 66) return 'larghetto'
  if (bpm < 76) return 'adagio'
  if (bpm < 108) return 'andante'
  if (bpm < 120) return 'moderato'
  if (bpm < 156) return 'allegro'
  if (bpm < 176) return 'vivace'
  return 'presto'
}

// ----------------------------------------------------------------------------------------------- keyboard

export type KeyAction = { type: 'toggle' } | { type: 'bpm'; delta: number }

/**
 * Space starts/stops; ArrowUp/Right = +1, ArrowDown/Left = -1; Shift makes it 5. Keys are left alone when the
 * focus is on something that uses them itself (text fields, selects, buttons for Space). On a slider the arrows
 * are ours too, so Shift gives the same 5 there.
 */
export function keyAction(
  event: { key: string; shiftKey: boolean },
  target: { tag: string; type?: string },
): KeyAction | null {
  const tag = target.tag.toLowerCase()
  if (tag === 'textarea' || tag === 'select') return null
  const range = tag === 'input' && target.type === 'range'
  // Text-like inputs use every key themselves; a slider has no use for Space, so it stays ours.
  if (tag === 'input' && !range && target.type !== 'button' && target.type !== 'checkbox') return null
  const step = event.shiftKey ? 5 : 1
  switch (event.key) {
    case ' ':
    case 'Spacebar':
      return tag === 'button' || tag === 'a' || target.type === 'checkbox' || target.type === 'button'
        ? null
        : { type: 'toggle' }
    case 'ArrowUp':
    case 'ArrowRight':
      return { type: 'bpm', delta: step }
    case 'ArrowDown':
    case 'ArrowLeft':
      return { type: 'bpm', delta: -step }
    default:
      return null
  }
}

// ----------------------------------------------------------------------------------------------- tap tempo

/** A pause longer than this starts a new tap sequence. */
export const TAP_RESET_MS = 2000
export const TAP_WINDOW = 6

function meanInterval(taps: readonly number[]): number {
  return ((taps.at(-1) ?? 0) - (taps[0] ?? 0)) / (taps.length - 1)
}

/**
 * Adds a tap (ms timestamp) to the running sequence. A long pause, or a tap whose interval is far from the
 * running average (a missed or double tap), starts over from this tap. Only the last few taps are kept.
 */
export function registerTap(taps: readonly number[], now: number): number[] {
  const last = taps.at(-1)
  if (last === undefined || now - last > TAP_RESET_MS || now <= last) return [now]
  if (taps.length >= 3) {
    const average = meanInterval(taps)
    const interval = now - last
    if (interval < average * 0.5 || interval > average * 1.5) return [now]
  }
  return [...taps, now].slice(-TAP_WINDOW)
}

/** BPM from the taps, or `null` until there are two. Clamped to the supported range. */
export function tapBpm(taps: readonly number[]): number | null {
  if (taps.length < 2) return null
  const interval = meanInterval(taps)
  if (!(interval > 0)) return null
  return clampBpm(60000 / interval)
}
