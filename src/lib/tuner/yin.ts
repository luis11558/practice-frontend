/**
 * YIN pitch detection (de Cheveigné & Kawahara, 2002): difference function, cumulative mean normalised
 * difference, absolute threshold, parabolic interpolation. Own implementation, no dependency.
 */

export type PitchOptions = {
  /** Absolute threshold on the normalised difference (0.10–0.15 is typical). */
  threshold?: number
  minFrequency?: number
  maxFrequency?: number
}

export type PitchResult = { frequency: number; /** 1 = perfectly periodic, 0 = noise. */ clarity: number }

/** Below this RMS (full scale = 1) the input is treated as silence. */
export const SILENCE_RMS = 0.01

export function rms(buffer: Float32Array): number {
  let sum = 0
  for (let i = 0; i < buffer.length; i++) sum += buffer[i]! * buffer[i]!
  return Math.sqrt(sum / buffer.length)
}

/**
 * Detects the fundamental of `buffer`, or `null` when it is silent or not periodic enough. The window is split
 * in two: the first half is compared with itself shifted by tau, so it needs `buffer.length >= 2 * maxTau`.
 */
export function detectPitch(buffer: Float32Array, sampleRate: number, options: PitchOptions = {}): PitchResult | null {
  const { threshold = 0.12, minFrequency = 30, maxFrequency = 2200 } = options
  const half = Math.floor(buffer.length / 2)
  const tauMin = Math.max(2, Math.floor(sampleRate / maxFrequency))
  const tauMax = Math.min(half - 1, Math.ceil(sampleRate / minFrequency))
  if (tauMax <= tauMin + 2) return null
  if (rms(buffer) < SILENCE_RMS) return null

  // Step 1-2: difference function d(tau) and its cumulative mean normalisation d'(tau).
  const cmnd = new Float32Array(tauMax + 1)
  cmnd[0] = 1
  let running = 0
  for (let tau = 1; tau <= tauMax; tau++) {
    let sum = 0
    for (let i = 0; i < half; i++) {
      const delta = buffer[i]! - buffer[i + tau]!
      sum += delta * delta
    }
    running += sum
    cmnd[tau] = running === 0 ? 1 : (sum * tau) / running
  }

  // Step 3: the first dip under the threshold, followed down to its local minimum. Taking the FIRST one (not the
  // global minimum) is what avoids octave errors: multiples of the period are also dips.
  let tau = -1
  for (let t = tauMin; t <= tauMax; t++) {
    if (cmnd[t]! < threshold) {
      while (t + 1 <= tauMax && cmnd[t + 1]! < cmnd[t]!) t++
      tau = t
      break
    }
  }
  if (tau === -1) return null

  // Step 5: parabolic interpolation around the minimum for sub-sample precision.
  let refined = tau
  if (tau > 1 && tau < tauMax) {
    const a = cmnd[tau - 1]!
    const b = cmnd[tau]!
    const c = cmnd[tau + 1]!
    const denominator = a - 2 * b + c
    if (denominator !== 0) refined = tau + (a - c) / (2 * denominator)
  }
  const frequency = sampleRate / refined
  if (!(frequency >= minFrequency && frequency <= maxFrequency)) return null
  return { frequency, clarity: Math.max(0, Math.min(1, 1 - cmnd[tau]!)) }
}
