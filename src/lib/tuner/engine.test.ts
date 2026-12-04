import { describe, expect, it, vi } from 'vitest'
import { AUDIO_CONSTRAINTS, MicError, startTuner, type TunerDeps } from './engine'

function setup(options: { reject?: unknown; state?: 'running' | 'suspended' } = {}) {
  const track = Object.assign(new EventTarget(), { stop: vi.fn() })
  const stream = { getTracks: () => [track], getAudioTracks: () => [track] } as unknown as MediaStream
  const sine = new Float32Array(4096)
  for (let i = 0; i < sine.length; i++) sine[i] = 0.5 * Math.sin((2 * Math.PI * 220 * i) / 48000)
  const analyser = {
    fftSize: 0,
    smoothingTimeConstant: 1,
    getFloatTimeDomainData: (buffer: Float32Array) => buffer.set(sine),
  }
  const source = { connect: vi.fn() }
  const ctx = {
    sampleRate: 48000,
    state: (options.state ?? 'running') as 'suspended' | 'running' | 'closed',
    resume: vi.fn(async () => undefined),
    close: vi.fn(async () => {
      ctx.state = 'closed'
    }),
    createAnalyser: vi.fn(() => analyser),
    createMediaStreamSource: vi.fn(() => source),
  }
  let frame: () => void = () => undefined
  const stopTimer = vi.fn()
  const getUserMedia = vi.fn(async () => {
    if (options.reject) throw options.reject
    return stream
  })
  const deps: TunerDeps = {
    getUserMedia,
    createContext: () => ctx as never,
    every: (fn) => {
      frame = fn
      return stopTimer
    },
  }
  return { deps, track, ctx, analyser, source, frame: () => frame(), stopTimer, getUserMedia }
}

describe('startTuner', () => {
  it('asks for raw audio (no echo cancellation, noise suppression or AGC)', async () => {
    const h = setup()
    await startTuner(h.deps, vi.fn(), vi.fn())
    expect(h.getUserMedia).toHaveBeenCalledWith(AUDIO_CONSTRAINTS)
    expect(AUDIO_CONSTRAINTS.audio).toEqual({
      echoCancellation: false,
      noiseSuppression: false,
      autoGainControl: false,
    })
  })

  it('analyses 4096 samples and reports pitch frames; the source is not routed to the speakers', async () => {
    const h = setup()
    const onFrame = vi.fn()
    await startTuner(h.deps, onFrame, vi.fn())
    expect(h.analyser.fftSize).toBe(4096)
    expect(h.source.connect).toHaveBeenCalledWith(h.analyser)
    h.frame()
    const frame = onFrame.mock.calls[0]![0] as { pitch: { frequency: number } | null; level: number }
    expect(frame.pitch?.frequency).toBeGreaterThan(219)
    expect(frame.pitch?.frequency).toBeLessThan(221)
    expect(frame.level).toBeGreaterThan(0.3)
  })

  it('resumes a suspended AudioContext', async () => {
    const h = setup({ state: 'suspended' })
    await startTuner(h.deps, vi.fn(), vi.fn())
    expect(h.ctx.resume).toHaveBeenCalled()
  })

  it('stop() stops every track, closes the AudioContext and the timer, and silences frames', async () => {
    const h = setup()
    const onFrame = vi.fn()
    const session = await startTuner(h.deps, onFrame, vi.fn())
    session.stop()
    session.stop() // idempotent
    expect(h.track.stop).toHaveBeenCalledTimes(1)
    expect(h.ctx.close).toHaveBeenCalledTimes(1)
    expect(h.stopTimer).toHaveBeenCalledTimes(1)
    h.frame()
    expect(onFrame).not.toHaveBeenCalled()
  })

  it('releases everything and reports ended when the device disappears', async () => {
    const h = setup()
    const onEnded = vi.fn()
    await startTuner(h.deps, vi.fn(), onEnded)
    h.track.dispatchEvent(new Event('ended'))
    expect(onEnded).toHaveBeenCalledTimes(1)
    expect(h.track.stop).toHaveBeenCalled()
    expect(h.ctx.close).toHaveBeenCalled()
  })

  it.each([
    ['NotAllowedError', 'denied'],
    ['NotFoundError', 'no-device'],
    ['NotReadableError', 'busy'],
  ])('maps %s to a MicError(%s) and opens nothing', async (name, problem) => {
    const h = setup({ reject: Object.assign(new Error('x'), { name }) })
    await expect(startTuner(h.deps, vi.fn(), vi.fn())).rejects.toMatchObject({ problem })
    await expect(startTuner(h.deps, vi.fn(), vi.fn())).rejects.toBeInstanceOf(MicError)
    expect(h.ctx.close).not.toHaveBeenCalled()
  })

  it('stops the tracks if the AudioContext cannot be created', async () => {
    const h = setup()
    const deps: TunerDeps = {
      ...h.deps,
      createContext: () => {
        throw new TypeError('no AudioContext')
      },
    }
    await expect(startTuner(deps, vi.fn(), vi.fn())).rejects.toMatchObject({ problem: 'unsupported' })
    expect(h.track.stop).toHaveBeenCalledTimes(1)
  })
})
