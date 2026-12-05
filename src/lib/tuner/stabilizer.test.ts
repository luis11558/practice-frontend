import { describe, expect, it } from 'vitest'
import { createStabilizer, trackInTune } from './stabilizer'

describe('createStabilizer', () => {
  it('returns the median of the last five readings (outliers do not move it)', () => {
    const s = createStabilizer()
    const out = [440, 441, 439, 440.5, 600].map((f, i) => s.push(f, i * 50))
    // 600 Hz is ~ +5 semitones: not an octave jump, so it enters the window, but the median ignores it
    expect(out.at(-1)?.frequency).toBeCloseTo(440.5, 6)
  })

  it('drops an isolated octave jump and holds the previous value', () => {
    const s = createStabilizer()
    ;[220, 220.5, 219.8, 220.2].forEach((f, i) => s.push(f, i * 50))
    const jump = s.push(440, 200)
    expect(jump?.frequency).toBeCloseTo(220.1, 0)
    // back to the real note: the lone jump never entered the window
    expect(s.push(220.1, 250)?.frequency).toBeCloseTo(220.1, 0)
  })

  it('accepts a sustained octave change (two agreeing readings)', () => {
    const s = createStabilizer()
    ;[220, 220, 220, 220].forEach((f, i) => s.push(f, i * 50))
    s.push(440, 200)
    const accepted = s.push(440.5, 250)
    expect(accepted?.frequency).toBeCloseTo(440.5, 6)
    expect(s.push(441, 300)?.frequency).toBeGreaterThan(440)
  })

  it('holds the last value (stale) for 600 ms after the signal is lost, then clears', () => {
    const s = createStabilizer()
    s.push(330, 0)
    s.push(330, 50)
    expect(s.push(null, 300)).toEqual({ frequency: 330, stale: true })
    expect(s.push(null, 650)).toEqual({ frequency: 330, stale: true })
    expect(s.push(null, 700)).toBeNull()
    expect(s.push(null, 800)).toBeNull()
  })

  it('starts fresh after the hold expired (an old window does not bias the new note)', () => {
    const s = createStabilizer()
    ;[330, 330, 330].forEach((f, i) => s.push(f, i * 50))
    s.push(null, 2000)
    expect(s.push(110, 2100)?.frequency).toBe(110)
  })

  it('returns null when there was never a reading', () => {
    expect(createStabilizer().push(null, 0)).toBeNull()
  })

  it('reset() forgets everything', () => {
    const s = createStabilizer()
    s.push(440, 0)
    s.reset()
    expect(s.push(null, 10)).toBeNull()
  })
})

describe('trackInTune', () => {
  it('marks a string done after 800 ms in tune, and a wobble restarts the count', () => {
    let t = { since: null as number | null, done: false }
    t = trackInTune(t, true, 0)
    expect(t.done).toBe(false)
    t = trackInTune(t, true, 700)
    expect(t.done).toBe(false)
    t = trackInTune(t, false, 750)
    expect(t.since).toBeNull()
    t = trackInTune(t, true, 800)
    t = trackInTune(t, true, 1599)
    expect(t.done).toBe(false)
    t = trackInTune(t, true, 1600)
    expect(t.done).toBe(true)
    // done sticks
    expect(trackInTune(t, false, 2000).done).toBe(true)
  })
})
