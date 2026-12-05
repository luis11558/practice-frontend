/**
 * Smoothing for raw pitch readings: median of the last few, isolated octave jumps dropped, and a short hold so
 * the display does not blank between plucks. Pure: time comes in as an argument.
 */

export type Stable = {
  frequency: number
  /** true while holding the last value after the signal was lost. */ stale: boolean
}

export type Stabilizer = { push: (frequency: number | null, nowMs: number) => Stable | null; reset: () => void }

export const MEDIAN_SIZE = 5
export const HOLD_MS = 600
/** Semitones around an octave that count as "an octave jump". */
const OCTAVE_TOLERANCE = 0.6

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b)
  const mid = Math.floor(sorted.length / 2)
  return sorted.length % 2 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2
}

function semitones(a: number, b: number): number {
  return 12 * Math.log2(a / b)
}

export function createStabilizer(options: { size?: number; holdMs?: number } = {}): Stabilizer {
  const size = options.size ?? MEDIAN_SIZE
  const holdMs = options.holdMs ?? HOLD_MS
  let recent: number[] = [] // frequencies
  let last: { frequency: number; at: number } | null = null
  // A reading an octave away from the current median is held back until a second one agrees.
  let pendingOctave: number | null = null

  return {
    push(frequency, nowMs) {
      if (frequency === null) {
        if (last && nowMs - last.at <= holdMs) return { frequency: last.frequency, stale: true }
        recent = []
        last = null
        pendingOctave = null
        return null
      }
      if (recent.length >= 3) {
        const center = median(recent)
        const jump = Math.abs(semitones(frequency, center))
        const isOctave = Math.abs(jump - 12) < OCTAVE_TOLERANCE || Math.abs(jump - 24) < OCTAVE_TOLERANCE
        if (isOctave) {
          const confirmed = pendingOctave !== null && Math.abs(semitones(frequency, pendingOctave)) < 1
          pendingOctave = frequency
          if (!confirmed) return last ? { frequency: last.frequency, stale: false } : null
          recent = [] // two agreeing readings in the new octave: the note really changed
        } else {
          pendingOctave = null
        }
      }
      recent.push(frequency)
      if (recent.length > size) recent.shift()
      const value = median(recent)
      last = { frequency: value, at: nowMs }
      return { frequency: value, stale: false }
    },
    reset() {
      recent = []
      last = null
      pendingOctave = null
    },
  }
}

export type InTuneTrack = { since: number | null; done: boolean }

/** Marks a string as done after it stayed in tune for `holdMs`; any other reading restarts the count. */
export function trackInTune(track: InTuneTrack, inTune: boolean, nowMs: number, holdMs = 800): InTuneTrack {
  if (!inTune) return { since: null, done: track.done }
  const since = track.since ?? nowMs
  return { since, done: track.done || nowMs - since >= holdMs }
}
