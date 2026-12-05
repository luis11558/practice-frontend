import { describe, expect, it } from 'vitest'
import { pickShellLocale } from './shell-locale'
import { reconnectHref, shellViewFor } from './shell-routes'
import {
  metronomeSnapshotSchema,
  practiceSnapshotSchema,
  profileSnapshotSchema,
  tunerSnapshotSchema,
} from './snapshot-schemas'

describe('shellViewFor (what the offline shell shows for the URL that was asked)', () => {
  it('maps the offline-capable screens', () => {
    expect(shellViewFor('/')).toBe('home')
    expect(shellViewFor('/stats')).toBe('stats')
    expect(shellViewFor('/practice')).toBe('practice')
    expect(shellViewFor('/tools/metronome')).toBe('metronome')
    expect(shellViewFor('/tools/tuner')).toBe('tuner')
    expect(shellViewFor('/tools/tuner/')).toBe('tuner')
  })
  it('everything else is an honest “not available offline”', () => {
    for (const path of [
      '/friends',
      '/profile',
      '/u/ana',
      '/login',
      '/~offline',
      '/tools',
      '/tools/other',
      '/practice/x',
    ]) {
      expect(shellViewFor(path)).toBe('unavailable')
    }
  })
})

describe('reconnectHref', () => {
  it('goes back to the same page, never off-origin and never to the shell itself', () => {
    expect(reconnectHref('/stats', '?a=1')).toBe('/stats?a=1')
    expect(reconnectHref('/~offline', '')).toBe('/')
    expect(reconnectHref('//evil.example', '')).toBe('/')
    expect(reconnectHref('evil', '')).toBe('/')
  })
})

describe('pickShellLocale', () => {
  it('prefers the user’s cookie, then the browser languages, then Spanish', () => {
    expect(pickShellLocale('a=1; NEXT_LOCALE=en; b=2', ['es-ES'])).toBe('en')
    expect(pickShellLocale('a=1', ['en-US', 'es'])).toBe('en')
    expect(pickShellLocale('NEXT_LOCALE=fr', ['de'])).toBe('es')
    expect(pickShellLocale('', [])).toBe('es')
  })
})

describe('snapshot schemas', () => {
  const practice = {
    instruments: [{ id: 'i1', name: 'Violín', family: 'bowed_strings', isPrimary: true }],
    defaultInstrumentId: 'i1',
    defaultMode: 'stopwatch',
    defaultCountdownSeconds: 1800,
    keepScreenAwake: false,
  }
  it('accept what the pages store', () => {
    expect(practiceSnapshotSchema.safeParse(practice).success).toBe(true)
    expect(
      metronomeSnapshotSchema.safeParse({
        userId: 'u',
        settings: { bpm: 100 },
        keepScreenAwake: false,
        loadFailed: false,
      }).success,
    ).toBe(true)
    expect(
      tunerSnapshotSchema.safeParse({
        userId: 'u',
        a4Hz: 440,
        naming: 'english',
        keepScreenAwake: false,
        loadFailed: false,
        instruments: [
          {
            id: 'i1',
            name: 'Violín',
            isPrimary: true,
            tunings: [{ id: 't', name: 'Standard', midiNotes: [55, 62], isDefault: true, custom: false }],
          },
        ],
      }).success,
    ).toBe(true)
    expect(profileSnapshotSchema.safeParse({ displayName: null, nickname: 'ana' }).success).toBe(true)
  })
  it('reject tampered or outdated shapes', () => {
    expect(practiceSnapshotSchema.safeParse({ ...practice, defaultMode: 'x' }).success).toBe(false)
    expect(practiceSnapshotSchema.safeParse({ ...practice, defaultCountdownSeconds: 5 }).success).toBe(false)
    expect(practiceSnapshotSchema.safeParse({ ...practice, instruments: 'nope' }).success).toBe(false)
    expect(
      tunerSnapshotSchema.safeParse({
        a4Hz: 440,
        naming: 'english',
        keepScreenAwake: false,
        instruments: [
          {
            id: 'i',
            name: 'n',
            isPrimary: true,
            tunings: [{ id: 't', name: 'n', midiNotes: [999], isDefault: true, custom: false }],
          },
        ],
      }).success,
    ).toBe(false)
    expect(profileSnapshotSchema.safeParse({}).success).toBe(false)
  })
})
