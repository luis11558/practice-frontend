import { describe, expect, it, vi } from 'vitest'
import { MetronomeEngine, type EngineContext, type EngineDeps } from './engine'
import { DEFAULT_SETTINGS } from './rules'

type Click = { start: number; freq: number; peak: number }

function fakeContext(initial: 'suspended' | 'running' = 'suspended') {
  const clicks: Click[] = []
  const master = { gain: { value: 1, setTargetAtTime: vi.fn() }, connect: vi.fn() }
  const ctx = {
    currentTime: 0,
    state: initial as 'suspended' | 'running' | 'closed',
    outputLatency: 0,
    destination: {},
    resume: vi.fn(async () => {
      ctx.state = 'running'
    }),
    close: vi.fn(async () => {
      ctx.state = 'closed'
    }),
    createGain: vi.fn(() => {
      // The first gain is the master; the others are per-click envelopes.
      if (!ctx.createGain.mock.calls.length || ctx.createGain.mock.calls.length === 1) return master
      const env = {
        gain: { setValueAtTime: vi.fn(), linearRampToValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() },
        connect: vi.fn(),
      }
      return env
    }),
    createOscillator: vi.fn(() => {
      const click: Click = { start: -1, freq: 0, peak: 0 }
      const osc = {
        type: 'sine',
        frequency: {
          set value(v: number) {
            click.freq = v
          },
        },
        connect: vi.fn(),
        start: (t: number) => {
          click.start = t
          clicks.push(click)
        },
        stop: vi.fn(),
      }
      return osc
    }),
  }
  return { ctx: ctx as unknown as EngineContext & typeof ctx, clicks, master }
}

function setup(hidden = false) {
  const fake = fakeContext()
  let onTick: () => void = () => undefined
  const stopTicker = vi.fn()
  const deps: EngineDeps = {
    createContext: () => fake.ctx,
    createTicker: (cb) => {
      onTick = cb
      return { stop: stopTicker }
    },
    isHidden: () => hidden,
  }
  return { ...fake, deps, tick: () => onTick(), stopTicker }
}

describe('MetronomeEngine', () => {
  it('does nothing (no AudioContext) until start() is called from a gesture', () => {
    const create = vi.fn()
    new MetronomeEngine({ createContext: create, createTicker: vi.fn(), isHidden: () => false }, DEFAULT_SETTINGS)
    expect(create).not.toHaveBeenCalled()
  })

  it('resumes a suspended context on start and schedules clicks on the audio clock only', async () => {
    const h = setup()
    const engine = new MetronomeEngine(h.deps, { ...DEFAULT_SETTINGS, bpm: 120 })
    await engine.start()
    expect(h.ctx.resume).toHaveBeenCalledTimes(1)
    expect(engine.isRunning).toBe(true)
    // first pump already queued the first beats within the lookahead (0.15 s): t=0.06 only
    expect(h.clicks.map((c) => c.start)).toEqual([0.06])
    // the timer is late (200 ms): the audio clock moved, the queue is topped up at exact beat times
    h.ctx.currentTime = 0.2
    h.tick()
    h.ctx.currentTime = 0.5
    h.tick()
    expect(h.clicks.map((c) => Number(c.start.toFixed(6)))).toEqual([0.06, 0.56])
  })

  it('applies a tempo change to ticks not yet scheduled', async () => {
    const h = setup()
    const engine = new MetronomeEngine(h.deps, { ...DEFAULT_SETTINGS, bpm: 60 })
    await engine.start()
    expect(h.clicks).toHaveLength(1)
    engine.setSettings({ ...DEFAULT_SETTINGS, bpm: 120 })
    h.ctx.currentTime = 0.5
    h.tick() // lookahead to 0.65: next beat was computed at 60 BPM (1.06): nothing yet
    h.ctx.currentTime = 1
    h.tick() // 1.06 now due at the old period, then 0.5 s apart
    h.ctx.currentTime = 1.5
    h.tick()
    expect(h.clicks.map((c) => Number(c.start.toFixed(6)))).toEqual([0.06, 1.06, 1.56])
  })

  it('uses a long lookahead while the tab is hidden', async () => {
    const h = setup(true)
    const engine = new MetronomeEngine(h.deps, { ...DEFAULT_SETTINGS, bpm: 120 })
    await engine.start()
    expect(h.clicks.length).toBeGreaterThanOrEqual(2) // 1.2 s of ticks at once
  })

  it('stop() halts the timer and the scheduling; start() again restarts from the beat one', async () => {
    const h = setup()
    const engine = new MetronomeEngine(h.deps, DEFAULT_SETTINGS)
    await engine.start()
    engine.stop()
    expect(h.stopTicker).toHaveBeenCalledTimes(1)
    expect(engine.isRunning).toBe(false)
    const count = h.clicks.length
    h.ctx.currentTime = 5
    h.tick()
    expect(h.clicks).toHaveLength(count)
    expect(engine.visualTick()).toBeNull()
    await engine.start()
    expect(h.clicks.at(-1)?.start).toBeCloseTo(5.06, 6)
  })

  it('dispose() closes the AudioContext', async () => {
    const h = setup()
    const engine = new MetronomeEngine(h.deps, DEFAULT_SETTINGS)
    await engine.start()
    await engine.dispose()
    expect(h.ctx.close).toHaveBeenCalledTimes(1)
    expect(h.stopTicker).toHaveBeenCalled()
  })

  it('visualTick follows the audio clock minus the output latency', async () => {
    const h = setup()
    h.ctx.outputLatency = 0.1
    const engine = new MetronomeEngine(h.deps, { ...DEFAULT_SETTINGS, bpm: 60 })
    await engine.start()
    h.ctx.currentTime = 0.1
    expect(engine.visualTick()).toBeNull() // 0.06 + 0.1 > 0.1
    h.ctx.currentTime = 0.17
    expect(engine.visualTick()?.beat).toBe(0)
  })

  it('does not schedule muted accents but still reports them visually', async () => {
    const h = setup()
    const engine = new MetronomeEngine(h.deps, { ...DEFAULT_SETTINGS, accents: ['mute', 'normal', 'normal', 'normal'] })
    await engine.start()
    expect(h.clicks).toHaveLength(0)
    h.ctx.currentTime = 0.1
    expect(engine.visualTick()).toMatchObject({ beat: 0, level: 'mute' })
  })
})
