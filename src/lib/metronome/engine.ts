import { clampBpm, volumeToGain, type MetronomeSettings } from './rules'
import { dueVisual, lookaheadSeconds, startState, takeDue, type ScheduledTick, type SchedulerState } from './scheduler'
import { scheduleClick } from './sounds'

export const TICK_MS = 25
/** First click this long after pressing play, so the graph is ready. */
const START_DELAY = 0.06

/** The slice of AudioContext the engine uses (a fake satisfies it in tests). */
export type EngineContext = Pick<
  AudioContext,
  'currentTime' | 'state' | 'resume' | 'close' | 'createOscillator' | 'createGain' | 'destination'
> & { outputLatency?: number; baseLatency?: number }

export type Ticker = { stop: () => void }

export type EngineDeps = {
  createContext: () => EngineContext
  /** Calls `onTick` every `ms` until stopped. Browsers use a Worker (not throttled like main-thread timers). */
  createTicker: (onTick: () => void, ms: number) => Ticker
  isHidden: () => boolean
}

/**
 * "A Tale of Two Clocks": a timer only wakes this up to top up a queue; every click is scheduled on the audio
 * clock (`osc.start(time)`), so timer jitter or throttling cannot shift a click that is already queued.
 */
export class MetronomeEngine {
  private ctx: EngineContext | null = null
  private master: GainNode | null = null
  private ticker: Ticker | null = null
  private state: SchedulerState = startState(0)
  private queue: ScheduledTick[] = []
  private running = false
  private lastVisual: ScheduledTick | null = null
  private settings: MetronomeSettings

  constructor(
    private readonly deps: EngineDeps,
    settings: MetronomeSettings,
  ) {
    this.settings = settings
  }

  get isRunning(): boolean {
    return this.running
  }

  /** Must be called from a user gesture: creates (first time) and resumes the AudioContext. */
  async start(): Promise<void> {
    if (this.running) return
    this.ctx ??= this.deps.createContext()
    if (!this.master) {
      this.master = this.ctx.createGain()
      this.master.connect(this.ctx.destination)
    }
    this.master.gain.value = volumeToGain(this.settings.volume)
    if (this.ctx.state === 'suspended') await this.ctx.resume()
    this.state = startState(this.ctx.currentTime + START_DELAY)
    this.queue = []
    this.lastVisual = null
    this.running = true
    this.pump()
    this.ticker = this.deps.createTicker(() => this.pump(), TICK_MS)
  }

  stop(): void {
    this.running = false
    this.ticker?.stop()
    this.ticker = null
    this.queue = []
  }

  /** Stops and releases the AudioContext. */
  async dispose(): Promise<void> {
    this.stop()
    const ctx = this.ctx
    this.ctx = null
    this.master = null
    if (ctx && ctx.state !== 'closed') await ctx.close().catch(() => undefined)
  }

  /** Applies to ticks not scheduled yet (tempo changes follow the beat, never rewrite what is queued). */
  setSettings(next: MetronomeSettings): void {
    this.settings = { ...next, bpm: clampBpm(next.bpm) }
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(volumeToGain(next.volume), this.ctx.currentTime, 0.01)
    }
  }

  /** Top up the queue. Public so tests (and the ticker) can drive it. */
  pump(): void {
    const ctx = this.ctx
    const master = this.master
    if (!this.running || !ctx || !master) return
    const { state, ticks } = takeDue(this.state, this.settings, ctx.currentTime, lookaheadSeconds(this.deps.isHidden()))
    this.state = state
    for (const tick of ticks) {
      scheduleClick(ctx, master, tick, this.settings.sound)
      this.queue.push(tick)
    }
  }

  /** The tick that should be lit right now (audio clock minus output latency), or `null` before the first. */
  visualTick(): ScheduledTick | null {
    const ctx = this.ctx
    if (!ctx || !this.running) return null
    const latency = ctx.outputLatency ?? ctx.baseLatency ?? 0
    const { current, rest } = dueVisual(this.queue, ctx.currentTime, latency)
    this.queue = rest
    if (current) this.lastVisual = current
    return this.lastVisual
  }
}

/** Real timer: a Worker ticking every `ms` (allowed by `worker-src blob:`), or `setInterval` if it cannot start. */
export function createWorkerTicker(onTick: () => void, ms: number): Ticker {
  let worker: Worker | null = null
  let url: string | null = null
  try {
    const source = `setInterval(function(){postMessage(0)},${Math.round(ms)})`
    url = URL.createObjectURL(new Blob([source], { type: 'text/javascript' }))
    worker = new Worker(url)
    worker.onmessage = onTick
    worker.onerror = () => undefined
  } catch {
    worker = null
  }
  if (worker) {
    const w = worker
    const u = url
    return {
      stop: () => {
        w.terminate()
        if (u) URL.revokeObjectURL(u)
      },
    }
  }
  const id = setInterval(onTick, ms)
  return { stop: () => clearInterval(id) }
}
