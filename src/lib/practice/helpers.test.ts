import { describe, expect, it } from 'vitest'
import { formatShortDuration, parseSavedSeconds } from './format'
import { newClientId } from './id'
import { pickDefaultInstrument, targetSecondsFrom } from './instruments'

describe('pickDefaultInstrument', () => {
  const list = [
    { id: 'v', name: 'Violín', family: 'bowed_strings', isPrimary: true },
    { id: 'p', name: 'Piano', family: 'keyboards', isPrimary: false },
  ]
  it('prefers the last used one, then the primary, then the first', () => {
    expect(pickDefaultInstrument(list, 'p')).toBe('p')
    expect(pickDefaultInstrument(list, 'gone')).toBe('v')
    expect(pickDefaultInstrument(list, null)).toBe('v')
    expect(pickDefaultInstrument([list[1]!], null)).toBe('p')
    expect(pickDefaultInstrument([], null)).toBeNull()
  })
})

describe('targetSecondsFrom', () => {
  it('accepts 1..720 whole minutes only', () => {
    expect(targetSecondsFrom(45)).toBe(2700)
    expect(targetSecondsFrom(0)).toBeNull()
    expect(targetSecondsFrom(721)).toBeNull()
    expect(targetSecondsFrom(1.5)).toBeNull()
    expect(targetSecondsFrom(Number.NaN)).toBeNull()
  })
})

describe('formatShortDuration / parseSavedSeconds', () => {
  it('formats compactly', () => {
    expect(formatShortDuration(30)).toBe('30 s')
    expect(formatShortDuration(47 * 60 + 52)).toBe('47 min 52 s')
    expect(formatShortDuration(45 * 60)).toBe('45 min')
    expect(formatShortDuration(3900)).toBe('1 h 05 min')
  })
  it('only trusts a plain number of seconds in the redirect', () => {
    expect(parseSavedSeconds('2872')).toBe(2872)
    for (const bad of [undefined, '', '0', '-5', '1e3', 'abc', '99999999', ['1', '2']]) {
      expect(parseSavedSeconds(bad as string)).toBeNull()
    }
  })
})

describe('newClientId', () => {
  it('uses randomUUID when available and falls back to a v4 UUID otherwise', () => {
    expect(
      newClientId({ randomUUID: () => 'fixed', getRandomValues: ((a: Uint8Array) => a) as Crypto['getRandomValues'] }),
    ).toBe('fixed')
    const id = newClientId({ getRandomValues: ((a: Uint8Array) => a.fill(255)) as Crypto['getRandomValues'] })
    expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/)
  })
})
