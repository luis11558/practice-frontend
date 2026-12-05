import type { Level, Sound } from './rules'
import type { ScheduledTick } from './scheduler'

/** Gain of each accent level relative to the master volume. `mute` is not audible. */
export const LEVEL_GAIN: Record<Level | 'sub', number> = { strong: 1, normal: 0.7, soft: 0.4, sub: 0.3, mute: 0 }

type Voice = { type: OscillatorType; freq: Record<Level | 'sub', number>; seconds: number }

const VOICES: Record<Sound, Voice> = {
  click: { type: 'square', freq: { strong: 2000, normal: 1500, soft: 1200, sub: 1000, mute: 0 }, seconds: 0.03 },
  wood: { type: 'triangle', freq: { strong: 1400, normal: 1000, soft: 800, sub: 700, mute: 0 }, seconds: 0.06 },
  beep: { type: 'sine', freq: { strong: 1760, normal: 1320, soft: 990, sub: 880, mute: 0 }, seconds: 0.09 },
}

/** The smallest context surface the clicks need; lets tests pass a fake. */
export type ClickContext = Pick<BaseAudioContext, 'createOscillator' | 'createGain'>

/**
 * Schedules one click on the audio clock: an oscillator with a short attack and an exponential decay, routed to
 * `destination`. All timing is `tick.time` (audio seconds), never a timer.
 */
export function scheduleClick(ctx: ClickContext, destination: AudioNode, tick: ScheduledTick, sound: Sound): void {
  const gain = LEVEL_GAIN[tick.level]
  if (gain <= 0) return
  const voice = VOICES[sound]
  const osc = ctx.createOscillator()
  const env = ctx.createGain()
  osc.type = voice.type
  osc.frequency.value = voice.freq[tick.level]
  env.gain.setValueAtTime(0.0001, tick.time)
  env.gain.linearRampToValueAtTime(gain, tick.time + 0.002)
  env.gain.exponentialRampToValueAtTime(0.0001, tick.time + voice.seconds)
  osc.connect(env)
  env.connect(destination)
  osc.start(tick.time)
  osc.stop(tick.time + voice.seconds + 0.01)
}
