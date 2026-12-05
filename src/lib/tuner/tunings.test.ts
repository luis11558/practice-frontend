import { describe, expect, it } from 'vitest'
import { parseTuningRow, sortTunings, validateCustomTuning } from './tunings'

const ME = 'u-1'
const row = (over: Record<string, unknown> = {}) => ({
  id: 't1',
  instrument_id: 'i1',
  owner_id: null,
  name: 'Estándar',
  midi_notes: [55, 62, 69, 76],
  is_default: true,
  ...over,
})

describe('parseTuningRow', () => {
  it('reads a catalog row and an own row', () => {
    expect(parseTuningRow(row(), ME)).toEqual({
      id: 't1',
      instrumentId: 'i1',
      name: 'Estándar',
      midiNotes: [55, 62, 69, 76],
      isDefault: true,
      custom: false,
    })
    expect(parseTuningRow(row({ owner_id: ME, is_default: false }), ME)).toMatchObject({
      custom: true,
      isDefault: false,
    })
  })
  it('keeps an empty note list (chromatic)', () => {
    expect(parseTuningRow(row({ midi_notes: [] }), ME)?.midiNotes).toEqual([])
  })
  it('rejects malformed rows instead of throwing', () => {
    for (const bad of [
      null,
      'x',
      row({ id: 1 }),
      row({ midi_notes: 'no' }),
      row({ midi_notes: [60, 1.5] }),
      row({ midi_notes: [60, 200] }),
      row({ midi_notes: [60, '62'] }),
      row({ midi_notes: Array(13).fill(60) }),
      row({ name: null }),
    ])
      expect(parseTuningRow(bad, ME)).toBeNull()
  })
})

describe('sortTunings', () => {
  it('system default first, own last', () => {
    const t = (name: string, isDefault: boolean, custom: boolean) => ({
      id: name,
      name,
      midiNotes: [],
      isDefault,
      custom,
    })
    expect(sortTunings([t('Zeta', false, true), t('B', false, false), t('A', true, false)]).map((x) => x.name)).toEqual(
      ['A', 'B', 'Zeta'],
    )
  })
})

describe('validateCustomTuning', () => {
  it('accepts a name and notes in either naming', () => {
    expect(validateCustomTuning('  Drop D ', 'D2 A2 D3 G3 B3 E4')).toEqual({
      ok: true,
      name: 'Drop D',
      midiNotes: [38, 45, 50, 55, 59, 64],
    })
    expect(validateCustomTuning('DADGAD', 'Re2 La2 Re3 Sol3 La3 Re4')).toMatchObject({ ok: true })
  })
  it('rejects an empty or too long name and bad notes', () => {
    expect(validateCustomTuning('   ', 'D2')).toEqual({ ok: false, errors: ['name'] })
    expect(validateCustomTuning('x'.repeat(61), 'D2')).toEqual({ ok: false, errors: ['name'] })
    expect(validateCustomTuning('x'.repeat(60), 'D2')).toMatchObject({ ok: true })
    expect(validateCustomTuning('ok', '')).toEqual({ ok: false, errors: ['notes'] })
    expect(validateCustomTuning('', 'nope')).toEqual({ ok: false, errors: ['name', 'notes'] })
    expect(validateCustomTuning('ok', 'D2 H3')).toEqual({ ok: false, errors: ['notes'] })
  })
})
