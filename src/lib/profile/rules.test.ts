import { describe, expect, it } from 'vitest'
import {
  AVATAR_MAX_BYTES,
  avatarPathIssue,
  avatarPublicUrl,
  bioIssue,
  buildAvatarPath,
  buildCustomInstrument,
  buildProfileUpdate,
  buildSetInstrumentsArgs,
  customInstrumentIssue,
  displayNameIssue,
  mapProfileError,
  parseA4,
  sameSelection,
  parsePublicCard,
  resolvePublicNickname,
  validateAvatarFile,
} from './rules'

describe('validateAvatarFile (bucket avatars: 2 MiB, jpeg/png/webp)', () => {
  it('accepts allowed types up to the limit', () => {
    expect(validateAvatarFile({ type: 'image/png', size: 1000 })).toBeNull()
    expect(validateAvatarFile({ type: 'image/jpeg', size: AVATAR_MAX_BYTES })).toBeNull()
    expect(validateAvatarFile({ type: 'image/webp', size: 1 })).toBeNull()
  })
  it('rejects other types', () => {
    expect(validateAvatarFile({ type: 'image/gif', size: 10 })).toBe('type')
    expect(validateAvatarFile({ type: 'image/svg+xml', size: 10 })).toBe('type')
    expect(validateAvatarFile({ type: '', size: 10 })).toBe('type')
  })
  it('rejects empty files and files over 2 MiB', () => {
    expect(validateAvatarFile({ type: 'image/png', size: AVATAR_MAX_BYTES + 1 })).toBe('size')
    expect(validateAvatarFile({ type: 'image/png', size: 0 })).toBe('size')
  })
})

describe('buildAvatarPath', () => {
  const uid = 'a0000000-0000-4000-8000-0000000000a1'
  it('builds <uid>/avatar-<timestamp>.<ext> that the DB constraint accepts', () => {
    const path = buildAvatarPath(uid, 'image/webp', 1700000000000)
    expect(path).toBe(`${uid}/avatar-1700000000000.webp`)
    expect(avatarPathIssue(uid, path)).toBeNull()
    expect(buildAvatarPath(uid, 'image/jpeg', 5)).toBe(`${uid}/avatar-5.jpg`)
    expect(buildAvatarPath(uid, 'image/png', 5)).toBe(`${uid}/avatar-5.png`)
  })
  it('mirrors profiles_avatar_path_own_folder', () => {
    expect(avatarPathIssue(uid, 'b0000000-0000-4000-8000-0000000000b1/avatar-1.webp')).toBe('folder')
    expect(avatarPathIssue(uid, 'loose.webp')).toBe('folder')
    expect(avatarPathIssue(uid, `${uid}/../evil.webp`)).toBe('folder')
    expect(avatarPathIssue(uid, `${uid}/sub/x.webp`)).toBe('folder')
  })
})

describe('avatarPublicUrl', () => {
  it('builds the public bucket URL and encodes nothing unsafe', () => {
    expect(avatarPublicUrl('http://localhost:54321/', 'u1/avatar-1.webp')).toBe(
      'http://localhost:54321/storage/v1/object/public/avatars/u1/avatar-1.webp',
    )
    expect(avatarPublicUrl('http://localhost:54321', null)).toBeNull()
    expect(avatarPublicUrl('http://localhost:54321', '')).toBeNull()
  })
})

describe('text field rules', () => {
  it('display name: 1-80 characters after trimming', () => {
    expect(displayNameIssue('  ')).toBe('required')
    expect(displayNameIssue('Ana')).toBeNull()
    expect(displayNameIssue('x'.repeat(81))).toBe('tooLong')
    expect(displayNameIssue('x'.repeat(80))).toBeNull()
  })
  it('bio: at most 280 characters, optional', () => {
    expect(bioIssue('')).toBeNull()
    expect(bioIssue('x'.repeat(280))).toBeNull()
    expect(bioIssue('x'.repeat(281))).toBe('tooLong')
  })
})

describe('buildProfileUpdate', () => {
  it('normalizes values and turns empty optional fields into null', () => {
    expect(buildProfileUpdate({ nickname: ' Ana.Cello ', displayName: ' Ana ', bio: '  ', countryCode: '' })).toEqual({
      nickname: 'ana.cello',
      display_name: 'Ana',
      bio: null,
      country_code: null,
    })
    expect(buildProfileUpdate({ nickname: 'ana', displayName: 'Ana', bio: ' Hola ', countryCode: 'co' })).toEqual({
      nickname: 'ana',
      display_name: 'Ana',
      bio: 'Hola',
      country_code: 'CO',
    })
  })
  it('returns null while anything is invalid', () => {
    expect(buildProfileUpdate({ nickname: 'a', displayName: 'Ana', bio: '', countryCode: '' })).toBeNull()
    expect(buildProfileUpdate({ nickname: 'ana', displayName: '', bio: '', countryCode: '' })).toBeNull()
    expect(
      buildProfileUpdate({ nickname: 'ana', displayName: 'Ana', bio: 'x'.repeat(281), countryCode: '' }),
    ).toBeNull()
  })
})

describe('parseA4 (practice_preferences_a4: 415–466 Hz, 2 decimals)', () => {
  it('parses valid values, comma or dot', () => {
    expect(parseA4('440')).toBe(440)
    expect(parseA4(' 442.5 ')).toBe(442.5)
    expect(parseA4('415')).toBe(415)
    expect(parseA4('466')).toBe(466)
    expect(parseA4('432,25')).toBe(432.25)
  })
  it('rejects out-of-range, too precise and non numeric input', () => {
    expect(parseA4('414.99')).toBeNull()
    expect(parseA4('466.01')).toBeNull()
    expect(parseA4('440.123')).toBeNull()
    expect(parseA4('abc')).toBeNull()
    expect(parseA4('')).toBeNull()
    expect(parseA4('4e2')).toBeNull()
  })
})

describe('mapProfileError', () => {
  it('maps database errors to message keys', () => {
    expect(mapProfileError({ code: '23505' })).toBe('nicknameTaken')
    expect(mapProfileError({ code: '23514' })).toBe('validation')
    expect(mapProfileError({ code: '22004' })).toBe('validation')
    expect(mapProfileError({ code: '28000' })).toBe('unauthenticated')
    expect(mapProfileError({ code: 'PGRST301' })).toBe('unauthenticated')
    expect(mapProfileError({ code: '42501' })).toBe('forbidden')
    expect(mapProfileError({ code: '99999' })).toBe('generic')
    expect(mapProfileError(null)).toBe('generic')
  })
})

describe('instruments', () => {
  it('buildSetInstrumentsArgs needs a primary and never repeats it as secondary', () => {
    expect(buildSetInstrumentsArgs({ primary: null, secondary: [] })).toBeNull()
    expect(buildSetInstrumentsArgs({ primary: 'a', secondary: ['b', 'a', 'b'] })).toEqual({
      p_primary: 'a',
      p_secondary: ['b'],
    })
  })
  it('sameSelection ignores secondary order', () => {
    expect(sameSelection({ primary: 'a', secondary: ['b', 'c'] }, { primary: 'a', secondary: ['c', 'b'] })).toBe(true)
    expect(sameSelection({ primary: 'a', secondary: ['b'] }, { primary: 'b', secondary: ['a'] })).toBe(false)
    expect(sameSelection({ primary: 'a', secondary: ['b'] }, { primary: 'a', secondary: [] })).toBe(false)
  })
  it('customInstrumentIssue validates name and family', () => {
    expect(customInstrumentIssue({ name: ' ', family: 'other' })).toBe('required')
    expect(customInstrumentIssue({ name: 'x'.repeat(61), family: 'other' })).toBe('tooLong')
    expect(customInstrumentIssue({ name: 'Kora', family: 'nope' })).toBe('family')
    expect(customInstrumentIssue({ name: 'Kora', family: 'plucked_strings' })).toBeNull()
  })
  it('customInstrumentIssue rejects a duplicate name (accent/case-insensitive) among known names', () => {
    expect(customInstrumentIssue({ name: ' violín ', family: 'other' }, ['Violin'])).toBe('duplicate')
    expect(customInstrumentIssue({ name: 'Kora', family: 'other' }, ['Violin'])).toBeNull()
  })
  it('buildCustomInstrument owns the row and sorts it after the catalog', () => {
    expect(buildCustomInstrument('u1', { name: ' Kora ', family: 'plucked_strings' })).toEqual({
      owner_id: 'u1',
      family: 'plucked_strings',
      name: 'Kora',
      sort_order: 1000,
    })
    expect(buildCustomInstrument('u1', { name: '', family: 'other' })).toBeNull()
  })
})

describe('public profile card', () => {
  const row = {
    nickname: 'ana',
    display_name: 'Ana',
    avatar_path: null,
    bio: 'Hola',
    country_code: 'CO',
    created_at: '2026-03-01T10:00:00Z',
    instruments: [
      { slug: 'violin', name: 'Violín', family: 'bowed_strings', is_primary: true },
      { slug: null, name: 'Kora', family: 'other', is_primary: false },
    ],
  }
  it('parses the first row and keeps only the public fields', () => {
    const card = parsePublicCard([{ ...row, onboarding_completed_at: 'leak', timezone: 'UTC' }])
    expect(card).toEqual({
      nickname: 'ana',
      displayName: 'Ana',
      avatarPath: null,
      bio: 'Hola',
      countryCode: 'CO',
      createdAt: '2026-03-01T10:00:00Z',
      instruments: [
        { name: 'Violín', family: 'bowed_strings', isPrimary: true },
        { name: 'Kora', family: 'other', isPrimary: false },
      ],
    })
    expect(JSON.stringify(card)).not.toContain('leak')
  })
  it('is null for no rows, malformed data or non-arrays (private and unknown look the same)', () => {
    expect(parsePublicCard([])).toBeNull()
    expect(parsePublicCard(null)).toBeNull()
    expect(parsePublicCard([{ nickname: 5 }])).toBeNull()
  })
})

describe('resolvePublicNickname (route param of /u/[nickname])', () => {
  it('normalizes valid nicknames', () => {
    expect(resolvePublicNickname('Ana.Cello')).toBe('ana.cello')
    expect(resolvePublicNickname('luis_99')).toBe('luis_99')
  })
  it('rejects malformed input without touching the database', () => {
    expect(resolvePublicNickname('a')).toBeNull()
    expect(resolvePublicNickname('.ana')).toBeNull()
    expect(resolvePublicNickname('ana%2Fx')).toBeNull()
    expect(resolvePublicNickname('%E0%A4%A')).toBeNull()
    expect(resolvePublicNickname('ana smith')).toBeNull()
    expect(resolvePublicNickname("x'; drop table profiles;--")).toBeNull()
  })
})
