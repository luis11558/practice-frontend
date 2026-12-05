import { describe, expect, it } from 'vitest'
import {
  buildCompleteOnboardingArgs,
  canContinue,
  mapRpcError,
  nicknameIssue,
  normalizeNickname,
  selectPrimary,
  toggleSecondary,
  type OnboardingData,
} from './rules'

const A = '00000000-0000-4000-8000-00000000000a'
const B = '00000000-0000-4000-8000-00000000000b'
const C = '00000000-0000-4000-8000-00000000000c'

const complete: OnboardingData = {
  nickname: 'Luis.Cello',
  displayName: '  Luis  ',
  countryCode: '',
  timezone: 'America/Bogota',
  primary: A,
  secondary: [B],
  profileVisibility: 'friends',
  statsVisibility: 'private',
}

describe('nickname rules (same format as profiles_nickname_format)', () => {
  it('normalizes with trim + lowercase', () => {
    expect(normalizeNickname('  Luis.Cello ')).toBe('luis.cello')
  })

  it.each(['abc', 'a_b.c9', 'x'.repeat(20)])('accepts %s', (value) => {
    expect(nicknameIssue(value)).toBeNull()
  })

  it.each([
    ['', 'required'],
    ['   ', 'required'],
    ['ab', 'format'],
    ['x'.repeat(21), 'format'],
    ['.abc', 'format'],
    ['abc.', 'format'],
    ['ab cd', 'format'],
    ['ab-cd', 'format'],
    ['ñandú', 'format'],
  ])('rejects %j as %s', (value, issue) => {
    expect(nicknameIssue(value)).toBe(issue)
  })
})

describe('instrument selection', () => {
  it('choosing a primary removes it from the secondaries', () => {
    expect(selectPrimary({ primary: A, secondary: [B, C] }, B)).toEqual({ primary: B, secondary: [C] })
  })

  it('toggles a secondary on and off', () => {
    const on = toggleSecondary({ primary: A, secondary: [] }, B)
    expect(on).toEqual({ primary: A, secondary: [B] })
    expect(toggleSecondary(on, B)).toEqual({ primary: A, secondary: [] })
  })

  it('never makes the primary a secondary', () => {
    expect(toggleSecondary({ primary: A, secondary: [B] }, A)).toEqual({ primary: A, secondary: [B] })
  })
})

describe('step gating', () => {
  it('profile step needs a valid nickname, a name and a timezone', () => {
    expect(canContinue(0, complete)).toBe(true)
    expect(canContinue(0, { ...complete, nickname: 'a' })).toBe(false)
    expect(canContinue(0, { ...complete, displayName: '   ' })).toBe(false)
    expect(canContinue(0, { ...complete, timezone: '' })).toBe(false)
  })

  it('instrument step needs a primary', () => {
    expect(canContinue(1, complete)).toBe(true)
    expect(canContinue(1, { ...complete, primary: null })).toBe(false)
  })

  it('privacy step needs BOTH choices, nothing is preselected', () => {
    expect(canContinue(2, complete)).toBe(true)
    expect(canContinue(2, { ...complete, profileVisibility: null })).toBe(false)
    expect(canContinue(2, { ...complete, statsVisibility: null })).toBe(false)
  })
})

describe('buildCompleteOnboardingArgs', () => {
  it('maps the wizard data to the RPC contract (L19)', () => {
    expect(buildCompleteOnboardingArgs(complete)).toEqual({
      p_nickname: 'luis.cello',
      p_display_name: 'Luis',
      p_country_code: null,
      p_timezone: 'America/Bogota',
      p_primary_instrument_id: A,
      p_secondary_instrument_ids: [B],
      p_profile_visibility: 'friends',
      p_stats_visibility: 'private',
    })
  })

  it('refuses incomplete data instead of sending it', () => {
    expect(buildCompleteOnboardingArgs({ ...complete, statsVisibility: null })).toBeNull()
    expect(buildCompleteOnboardingArgs({ ...complete, primary: null })).toBeNull()
  })
})

describe('mapRpcError', () => {
  it('maps a taken nickname', () => {
    expect(mapRpcError({ code: '23505', message: 'nickname_taken' })).toBe('nicknameTaken')
  })

  it.each(['22004', '22023', '22001', '22P02', '23503', '23514'])('maps validation code %s', (code) => {
    expect(mapRpcError({ code, message: 'x' })).toBe('validation')
  })

  it('maps missing authentication', () => {
    expect(mapRpcError({ code: '28000', message: 'not authenticated' })).toBe('unauthenticated')
  })

  it('falls back to generic', () => {
    expect(mapRpcError({ code: 'XX000', message: 'boom' })).toBe('generic')
    expect(mapRpcError(null)).toBe('generic')
  })
})
