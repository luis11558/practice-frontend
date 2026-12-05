import { describe, expect, it } from 'vitest'
import {
  DEFAULT_SETTINGS,
  clampBpm,
  defaultAccents,
  keyAction,
  nextLevel,
  parseMetronomeSettings,
  registerTap,
  tapBpm,
  tempoName,
  volumeToGain,
} from './rules'

describe('clampBpm', () => {
  it('keeps 20..300 and rounds', () => {
    expect(clampBpm(5)).toBe(20)
    expect(clampBpm(20)).toBe(20)
    expect(clampBpm(300)).toBe(300)
    expect(clampBpm(999)).toBe(300)
    expect(clampBpm(96.6)).toBe(97)
    expect(clampBpm(Number.NaN)).toBe(DEFAULT_SETTINGS.bpm)
  })
})

describe('parseMetronomeSettings (what comes back from jsonb)', () => {
  it('returns defaults for an empty object, null, arrays and primitives', () => {
    for (const raw of [{}, null, undefined, [], 'x', 7, true])
      expect(parseMetronomeSettings(raw)).toEqual(DEFAULT_SETTINGS)
  })

  it('reads a valid value as is', () => {
    const raw = {
      bpm: 132,
      beats: 6,
      unit: 8,
      subdivision: 'triplet',
      sound: 'wood',
      volume: 55,
      accents: ['strong', 'soft', 'soft', 'normal', 'mute', 'soft'],
    }
    expect(parseMetronomeSettings(raw)).toEqual(raw)
  })

  it('never crashes or goes out of range on corrupt fields, and keeps the valid ones', () => {
    const parsed = parseMetronomeSettings({
      bpm: 5000,
      beats: 99,
      unit: 'x',
      subdivision: 'quintuplet',
      sound: { a: 1 },
      volume: -20,
      accents: 'strong',
    })
    expect(parsed.bpm).toBe(300)
    expect(parsed.beats).toBe(4)
    expect(parsed.unit).toBe(4)
    expect(parsed.subdivision).toBe('quarter')
    expect(parsed.sound).toBe('click')
    expect(parsed.volume).toBe(0)
    expect(parsed.accents).toEqual(defaultAccents(4, 4))
    expect(parseMetronomeSettings({ bpm: '120', sound: 'beep' })).toMatchObject({ bpm: 96, sound: 'beep' })
  })

  it('drops invalid accent entries and fits the list to the beat count', () => {
    expect(
      parseMetronomeSettings({ beats: 3, accents: ['soft', 'bogus', 'mute', 'strong', 'normal'] }).accents,
    ).toEqual(['soft', 'mute', 'strong'])
    expect(parseMetronomeSettings({ beats: 3, accents: ['soft'] }).accents).toEqual(['soft', 'normal', 'normal'])
  })
})

describe('accents', () => {
  it('defaults: strong first; compound meters mark each group of three', () => {
    expect(defaultAccents(4, 4)).toEqual(['strong', 'normal', 'normal', 'normal'])
    expect(defaultAccents(6, 8)).toEqual(['strong', 'soft', 'soft', 'normal', 'soft', 'soft'])
    expect(defaultAccents(3, 8)).toEqual(['strong', 'normal', 'normal'])
  })

  it('cycles strong -> normal -> soft -> mute -> strong', () => {
    expect(nextLevel('strong')).toBe('normal')
    expect(nextLevel('normal')).toBe('soft')
    expect(nextLevel('soft')).toBe('mute')
    expect(nextLevel('mute')).toBe('strong')
  })
})

describe('tempoName and volumeToGain', () => {
  it('names the tempo', () => {
    expect(tempoName(96)).toBe('andante')
    expect(tempoName(20)).toBe('grave')
    expect(tempoName(120)).toBe('allegro')
    expect(tempoName(300)).toBe('presto')
  })
  it('maps volume to a bounded, increasing gain', () => {
    expect(volumeToGain(0)).toBe(0)
    expect(volumeToGain(100)).toBe(1)
    expect(volumeToGain(50)).toBeLessThan(0.5)
    expect(volumeToGain(500)).toBe(1)
  })
})

describe('tap tempo', () => {
  const tapsAt = (times: number[]) => times.reduce<number[]>((taps, t) => registerTap(taps, t), [])

  it('needs two taps and averages the intervals', () => {
    expect(tapBpm(tapsAt([1000]))).toBeNull()
    expect(tapBpm(tapsAt([1000, 1500]))).toBe(120)
    expect(tapBpm(tapsAt([0, 500, 1000, 1500, 2000]))).toBe(120)
    expect(tapBpm(tapsAt([0, 510, 1000, 1510]))).toBe(119) // 503.3 ms
  })

  it('starts over after a long pause', () => {
    expect(tapsAt([0, 500, 1000, 5000])).toEqual([5000])
  })

  it('starts over on an outlier (missed or double tap) once the pace is established', () => {
    expect(tapsAt([0, 500, 1000, 1100])).toEqual([1100])
    expect(tapsAt([0, 500, 1000, 1900])).toEqual([1900])
    // a slightly uneven tap is kept
    expect(tapsAt([0, 500, 1000, 1550])).toHaveLength(4)
  })

  it('keeps only the last six taps and ignores a non-increasing clock', () => {
    expect(tapsAt([0, 500, 1000, 1500, 2000, 2500, 3000, 3500])).toHaveLength(6)
    expect(registerTap([1000], 900)).toEqual([900])
  })

  it('clamps to the BPM range', () => {
    expect(tapBpm([0, 100])).toBe(300)
    expect(tapBpm([0, 1900])).toBe(32)
    expect(tapBpm([0, 2000])).toBe(30)
  })
})

describe('keyAction', () => {
  const body = { tag: 'BODY' }
  it('Space toggles, arrows move 1, Shift+arrows move 5', () => {
    expect(keyAction({ key: ' ', shiftKey: false }, body)).toEqual({ type: 'toggle' })
    expect(keyAction({ key: 'ArrowUp', shiftKey: false }, body)).toEqual({ type: 'bpm', delta: 1 })
    expect(keyAction({ key: 'ArrowRight', shiftKey: true }, body)).toEqual({ type: 'bpm', delta: 5 })
    expect(keyAction({ key: 'ArrowDown', shiftKey: false }, body)).toEqual({ type: 'bpm', delta: -1 })
    expect(keyAction({ key: 'ArrowLeft', shiftKey: true }, body)).toEqual({ type: 'bpm', delta: -5 })
    expect(keyAction({ key: 'a', shiftKey: false }, body)).toBeNull()
  })
  it('leaves keys to fields, selects and to the focused button (Space)', () => {
    expect(keyAction({ key: 'ArrowUp', shiftKey: false }, { tag: 'INPUT', type: 'text' })).toBeNull()
    expect(keyAction({ key: 'ArrowUp', shiftKey: true }, { tag: 'INPUT', type: 'range' })).toEqual({
      type: 'bpm',
      delta: 5,
    })
    expect(keyAction({ key: ' ', shiftKey: false }, { tag: 'INPUT', type: 'range' })).toEqual({ type: 'toggle' })
    expect(keyAction({ key: ' ', shiftKey: false }, { tag: 'SELECT' })).toBeNull()
    expect(keyAction({ key: ' ', shiftKey: false }, { tag: 'BUTTON' })).toBeNull()
    expect(keyAction({ key: 'ArrowUp', shiftKey: false }, { tag: 'BUTTON' })).toEqual({ type: 'bpm', delta: 1 })
  })
})
