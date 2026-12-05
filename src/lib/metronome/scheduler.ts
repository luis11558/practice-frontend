/**
 * Pure scheduler math for the "two clocks" metronome. Times are seconds on the audio clock. Nothing here touches
 * Web Audio or timers, so it runs against a fake clock in tests.
 */
import { TICKS_PER_BEAT, type Level, type MetronomeSettings } from './rules'

export type ScheduledTick = {
  /** Audio-clock time (seconds) the tick must start at. */
  time: number
  beat: number
  /** 0 = on the beat, 1.. = subdivision ticks. */
  sub: number
  /** `sub` for subdivision ticks, otherwise the accent of the beat. */
  level: Level | 'sub'
}

export type SchedulerState = { nextTime: number; beat: number; sub: number }

export function startState(firstTime: number): SchedulerState {
  return { nextTime: firstTime, beat: 0, sub: 0 }
}

/** Seconds between two ticks at the current tempo and subdivision. */
export function tickSeconds(settings: Pick<MetronomeSettings, 'bpm' | 'subdivision'>): number {
  return 60 / settings.bpm / TICKS_PER_BEAT[settings.subdivision]
}

/**
 * Emits every tick that starts before `now + lookahead` and returns the state to continue from. The settings are
 * read at each tick, so a tempo (or signature) change applies from the next unscheduled tick, never retroactively,
 * and the beat position is kept. If the engine was starved and `nextTime` is already in the past by more than
 * `maxLate`, scheduling resumes from `now` instead of firing a burst of overdue ticks.
 */
export function takeDue(
  state: SchedulerState,
  settings: MetronomeSettings,
  now: number,
  lookahead: number,
  maxLate = 0.05,
): { state: SchedulerState; ticks: ScheduledTick[] } {
  let { nextTime, beat, sub } = state
  if (nextTime < now - maxLate) nextTime = now
  const ticks: ScheduledTick[] = []
  const perBeat = TICKS_PER_BEAT[settings.subdivision]
  // Hard cap: 300 BPM x 4 ticks is 20/s, so even a long lookahead never needs more than this.
  for (let guard = 0; nextTime < now + lookahead && guard < 512; guard++) {
    if (beat >= settings.beats) beat = 0 // signature got shorter mid-run
    if (sub >= perBeat) sub = 0
    ticks.push({ time: nextTime, beat, sub, level: sub === 0 ? (settings.accents[beat] ?? 'normal') : 'sub' })
    nextTime += tickSeconds(settings)
    sub += 1
    if (sub >= perBeat) {
      sub = 0
      beat = (beat + 1) % settings.beats
    }
  }
  return { state: { nextTime, beat, sub }, ticks }
}

/** Longer lookahead while the tab is hidden: timers there can be throttled to once a second. */
export function lookaheadSeconds(hidden: boolean): number {
  return hidden ? 1.2 : 0.15
}

/**
 * The newest queued tick whose sound is already audible: the audio clock runs `outputLatency` ahead of what the
 * speakers play. Returns it together with the queue that is still pending.
 */
export function dueVisual(
  queue: readonly ScheduledTick[],
  now: number,
  outputLatency: number,
): { current: ScheduledTick | null; rest: ScheduledTick[] } {
  let current: ScheduledTick | null = null
  let index = 0
  while (index < queue.length && (queue[index]?.time ?? Infinity) + outputLatency <= now) {
    current = queue[index] ?? current
    index += 1
  }
  return { current, rest: queue.slice(index) }
}
