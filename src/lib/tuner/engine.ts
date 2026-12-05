import { classifyMicError, type MicProblem } from './permission'
import { detectPitch, rms, type PitchResult } from './yin'

export const FFT_SIZE = 4096
export const FRAME_MS = 50

/** getUserMedia without the processing that deforms the signal (doc 05 §5). */
export const AUDIO_CONSTRAINTS: MediaStreamConstraints = {
  audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
}

export class MicError extends Error {
  constructor(readonly problem: MicProblem) {
    super(problem)
    this.name = 'MicError'
  }
}

export type TunerContext = Pick<
  AudioContext,
  'sampleRate' | 'state' | 'resume' | 'close' | 'createAnalyser' | 'createMediaStreamSource'
>

export type TunerDeps = {
  getUserMedia: (constraints: MediaStreamConstraints) => Promise<MediaStream>
  createContext: () => TunerContext
  /** Calls `fn` every `ms`. Returns a function that stops it. */
  every: (fn: () => void, ms: number) => () => void
}

export type TunerSession = { stop: () => void }

export type Frame = { pitch: PitchResult | null; level: number }

/**
 * Opens the microphone and calls `onFrame` about every 50 ms with the pitch detected over the last 4096 samples
 * (an AnalyserNode window; ~85 ms at 48 kHz, enough for E1 at 41 Hz). `onEnded` fires if the device goes away.
 * Always releases everything it opened: tracks stopped, AudioContext closed. Throws a `MicError` if it cannot start.
 */
export async function startTuner(
  deps: TunerDeps,
  onFrame: (frame: Frame) => void,
  onEnded: () => void,
): Promise<TunerSession> {
  let stream: MediaStream | null = null
  let ctx: TunerContext | null = null
  const release = () => {
    stream?.getTracks().forEach((track) => track.stop())
    stream = null
    if (ctx && ctx.state !== 'closed') void ctx.close().catch(() => undefined)
    ctx = null
  }
  try {
    stream = await deps.getUserMedia(AUDIO_CONSTRAINTS)
    ctx = deps.createContext()
    if (ctx.state === 'suspended') await ctx.resume()
    const analyser = ctx.createAnalyser()
    analyser.fftSize = FFT_SIZE
    analyser.smoothingTimeConstant = 0
    ctx.createMediaStreamSource(stream).connect(analyser) // not connected to the speakers: no feedback
    const sampleRate = ctx.sampleRate
    const buffer = new Float32Array(analyser.fftSize)
    let stopped = false
    const stopTimer = deps.every(() => {
      if (stopped) return
      analyser.getFloatTimeDomainData(buffer)
      onFrame({ pitch: detectPitch(buffer, sampleRate), level: rms(buffer) })
    }, FRAME_MS)
    const stop = () => {
      if (stopped) return
      stopped = true
      stopTimer()
      release()
    }
    for (const track of stream.getAudioTracks()) {
      track.addEventListener('ended', () => {
        if (stopped) return
        stop()
        onEnded()
      })
    }
    return { stop }
  } catch (error) {
    release()
    throw new MicError(classifyMicError(error))
  }
}

export function browserDeps(): TunerDeps {
  return {
    getUserMedia: (constraints) => navigator.mediaDevices.getUserMedia(constraints),
    createContext: () => {
      const Ctor =
        window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
      if (!Ctor) throw new TypeError('AudioContext is not supported')
      return new Ctor()
    },
    every: (fn, ms) => {
      const id = window.setInterval(fn, ms)
      return () => window.clearInterval(id)
    },
  }
}
