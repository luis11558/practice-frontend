import { describe, expect, it } from 'vitest'
import { DEFAULT_SETTINGS, defaultAccents, type MetronomeSettings } from './rules'
import { dueVisual, lookaheadSeconds, startState, takeDue, tickSeconds, type ScheduledTick } from './scheduler'

const settings = (patch: Partial<MetronomeSettings> = {}): MetronomeSettings => ({ ...DEFAULT_SETTINGS, ...patch })

/** Runs the scheduler like the 25 ms timer would, against a fake audio clock. */
function run(s: MetronomeSettings, seconds: number, lookahead = 0.15, stepMs = 25) {
  let state = startState(0)
  const all: ScheduledTick[] = []
  for (let now = 0; now <= seconds; now += stepMs / 1000) {
    const out = takeDue(state, s, now, lookahead)
    state = out.state
    all.push(...out.ticks)
  }
  return all
}

describe('tickSeconds', () => {
  it('is 60/bpm divided by the ticks per beat', () => {
    expect(tickSeconds({ bpm: 120, subdivision: 'quarter' })).toBeCloseTo(0.5, 12)
    expect(tickSeconds({ bpm: 120, subdivision: 'eighth' })).toBeCloseTo(0.25, 12)
    expect(tickSeconds({ bpm: 120, subdivision: 'triplet' })).toBeCloseTo(1 / 6, 12)
    expect(tickSeconds({ bpm: 120, subdivision: 'sixteenth' })).toBeCloseTo(0.125, 12)
  })
})

describe('takeDue', () => {
  it('schedules beats at exact multiples of the beat period, cycling the accents', () => {
    const ticks = run(settings({ bpm: 120, beats: 3, accents: ['strong', 'soft', 'mute'] }), 3.1)
    expect(ticks.slice(0, 7).map((t) => [t.time, t.beat, t.level])).toEqual([
      [0, 0, 'strong'],
      [0.5, 1, 'soft'],
      [1, 2, 'mute'],
      [1.5, 0, 'strong'],
      [2, 1, 'soft'],
      [2.5, 2, 'mute'],
      [3, 0, 'strong'],
    ])
  })

  it('has no drift: 10 minutes at 137 BPM, every beat is at n * 60/137 within float error', () => {
    const period = 60 / 137
    let state = startState(0)
    const all: ScheduledTick[] = []
    for (let now = 0; now < 600; now += 0.025) {
      const out = takeDue(state, settings({ bpm: 137 }), now, 0.15)
      state = out.state
      all.push(...out.ticks)
    }
    expect(all.length).toBeGreaterThan(1370)
    all.forEach((t, i) => expect(Math.abs(t.time - i * period)).toBeLessThan(1e-6))
  })

  it('never schedules a tick twice and never skips one, whatever the timer cadence', () => {
    const fast = run(settings({ bpm: 90 }), 20, 0.15, 25)
    const slow = run(settings({ bpm: 90 }), 20, 0.15, 90) // main thread starved: timer every 90 ms
    const times = (ts: ScheduledTick[]) => ts.map((t) => Math.round(t.time * 1e6))
    expect(new Set(times(fast)).size).toBe(fast.length)
    expect(times(slow).slice(0, 25)).toEqual(times(fast).slice(0, 25))
  })

  it('emits subdivision ticks between beats, marked "sub"', () => {
    const ticks = run(settings({ bpm: 60, beats: 2, subdivision: 'triplet' }), 2.1)
    expect(ticks.slice(0, 7).map((t) => [Number(t.time.toFixed(4)), t.beat, t.sub, t.level])).toEqual([
      [0, 0, 0, 'strong'],
      [0.3333, 0, 1, 'sub'],
      [0.6667, 0, 2, 'sub'],
      [1, 1, 0, 'normal'],
      [1.3333, 1, 1, 'sub'],
      [1.6667, 1, 2, 'sub'],
      [2, 0, 0, 'strong'],
    ])
  })

  it('a tempo change mid-run applies to the next unscheduled tick, keeping beat position', () => {
    let state = startState(0)
    const first = takeDue(state, settings({ bpm: 60, beats: 4 }), 0, 1.1)
    state = first.state
    expect(first.ticks.map((t) => t.time)).toEqual([0, 1]) // already queued at 60 BPM
    const second = takeDue(state, settings({ bpm: 120, beats: 4 }), 1, 3.1)
    // tick at t=2 was already computed at 60 BPM; after it the new 0.5 s period applies
    expect(second.ticks.map((t) => [t.time, t.beat])).toEqual([
      [2, 2],
      [2.5, 3],
      [3, 0],
      [3.5, 1],
      [4, 2],
    ])
  })

  it('a shorter signature mid-run wraps the beat instead of reading past the accents', () => {
    const state = { nextTime: 0, beat: 5, sub: 0 }
    const { ticks } = takeDue(state, settings({ beats: 3, accents: defaultAccents(3, 4) }), 0, 0.1)
    expect(ticks[0]).toMatchObject({ beat: 0, level: 'strong' })
  })

  it('does not fire a burst of overdue ticks after being starved; it resumes from now', () => {
    const state = startState(1)
    const { ticks } = takeDue(state, settings({ bpm: 120 }), 30, 0.15)
    expect(ticks[0]?.time).toBe(30)
    expect(ticks.length).toBeLessThanOrEqual(2)
  })

  it('stays bounded at the maximum tempo with the longest lookahead', () => {
    const { ticks } = takeDue(startState(0), settings({ bpm: 300, subdivision: 'sixteenth' }), 0, 1.2)
    expect(ticks.length).toBe(24)
  })
})

describe('lookaheadSeconds', () => {
  it('is longer while the tab is hidden (throttled timers)', () => {
    expect(lookaheadSeconds(true)).toBeGreaterThan(lookaheadSeconds(false) * 4)
  })
})

describe('dueVisual', () => {
  const q: ScheduledTick[] = [1, 2, 3].map((time, i) => ({ time, beat: i, sub: 0, level: 'normal' }))
  it('lights a tick only once its sound is audible (clock minus output latency)', () => {
    expect(dueVisual(q, 0.9, 0).current).toBeNull()
    expect(dueVisual(q, 1.0, 0.05).current).toBeNull()
    expect(dueVisual(q, 1.05, 0.05).current?.beat).toBe(0)
  })
  it('skips to the newest due tick and keeps the pending ones', () => {
    const out = dueVisual(q, 2.5, 0)
    expect(out.current?.beat).toBe(1)
    expect(out.rest.map((t) => t.beat)).toEqual([2])
  })
})
