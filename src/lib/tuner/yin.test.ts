import { describe, expect, it } from 'vitest'
import { centsBetween } from './notes'
import { detectPitch, rms } from './yin'

const SR = 48000
const N = 4096

/** Sum of harmonics: `amps[k]` is the amplitude of harmonic k+1. */
function tone(freq: number, amps: number[] = [1], sampleRate = SR, n = N, phase = 0.3): Float32Array {
  const out = new Float32Array(n)
  const peak = amps.reduce((a, b) => a + Math.abs(b), 0)
  for (let i = 0; i < n; i++) {
    let v = 0
    amps.forEach((a, k) => (v += a * Math.sin(2 * Math.PI * freq * (k + 1) * (i / sampleRate) + phase * (k + 1))))
    out[i] = (0.5 * v) / peak
  }
  return out
}

function sawtooth(freq: number, harmonics = 12): Float32Array {
  return tone(
    freq,
    Array.from({ length: harmonics }, (_, k) => 1 / (k + 1)),
  )
}

/** Deterministic pseudo-noise (LCG), so the test never flakes. */
function noise(amount: number, seed = 1): Float32Array {
  const out = new Float32Array(N)
  let s = seed
  for (let i = 0; i < N; i++) {
    s = (s * 1664525 + 1013904223) >>> 0
    out[i] = amount * ((s / 2 ** 32) * 2 - 1)
  }
  return out
}

const add = (a: Float32Array, b: Float32Array) => a.map((v, i) => v + b[i]!)

function errorCents(buffer: Float32Array, expected: number, sampleRate = SR): number {
  const result = detectPitch(buffer, sampleRate)
  expect(result).not.toBeNull()
  return Math.abs(centsBetween(result!.frequency, expected))
}

describe('detectPitch: sine waves from E1 to 2 kHz, error <= 3 cents', () => {
  for (const f of [41.2, 55, 82.41, 110, 146.83, 196, 261.63, 329.63, 440, 659.26, 880, 1318.5, 2000]) {
    it(`${f} Hz`, () => {
      expect(errorCents(tone(f), f)).toBeLessThanOrEqual(3)
    })
  }

  it('also at 44.1 kHz', () => {
    expect(errorCents(tone(440, [1], 44100), 440, 44100)).toBeLessThanOrEqual(3)
    expect(errorCents(tone(41.2, [1], 44100), 41.2, 44100)).toBeLessThanOrEqual(3)
  })

  it('reports high clarity for a clean tone', () => {
    expect(detectPitch(tone(440), SR)!.clarity).toBeGreaterThan(0.95)
  })
})

describe('detectPitch: harmonic-rich signals do not produce octave errors', () => {
  for (const f of [82.41, 196, 440, 659.26]) {
    it(`sawtooth ${f} Hz`, () => {
      expect(errorCents(sawtooth(f), f)).toBeLessThanOrEqual(3)
    })
  }

  it('strong 2nd harmonic (weak fundamental) still resolves to the fundamental', () => {
    expect(errorCents(tone(220, [0.4, 1, 0.5]), 220)).toBeLessThanOrEqual(3)
  })

  it('strong 3rd harmonic (like a plucked string) still resolves to the fundamental', () => {
    expect(errorCents(tone(110, [0.5, 0.3, 1, 0.4]), 110)).toBeLessThanOrEqual(3)
  })
})

describe('detectPitch: noise and silence', () => {
  it('returns null for silence and for very quiet input', () => {
    expect(detectPitch(new Float32Array(N), SR)).toBeNull()
    expect(
      detectPitch(
        tone(440).map((v) => v * 0.01),
        SR,
      ),
    ).toBeNull() // rms ~ 0.0035
  })

  it('returns null for white noise', () => {
    expect(detectPitch(noise(0.5), SR)).toBeNull()
  })

  it('finds the tone under moderate noise (SNR ~ 20 dB) within 5 cents', () => {
    expect(errorCents(add(tone(196), noise(0.03, 7)), 196)).toBeLessThanOrEqual(5)
  })

  it('returns null when the window is too short for the lowest frequency', () => {
    expect(detectPitch(new Float32Array(64), SR)).toBeNull()
  })
})

describe('detectPitch: bounds', () => {
  it('ignores a pitch outside min/max frequency', () => {
    expect(detectPitch(tone(2000), SR, { maxFrequency: 1000 })).toBeNull()
  })
})

describe('rms', () => {
  it('is 0 for silence and amplitude/sqrt(2) for a sine', () => {
    expect(rms(new Float32Array(100))).toBe(0)
    expect(rms(tone(440))).toBeCloseTo(0.5 / Math.SQRT2, 2)
  })
})
