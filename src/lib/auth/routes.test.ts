import { describe, expect, it } from 'vitest'
import { buildLoginRedirect, isPublicPath, sanitizeNext } from './routes'

describe('isPublicPath', () => {
  it.each([
    '/login',
    '/register',
    '/forgot-password',
    '/reset-password',
    '/auth/callback',
    '/auth/confirm',
    '/u/luis',
    '/u',
  ])('%s is public', (path) => expect(isPublicPath(path)).toBe(true))

  it.each([
    '/',
    '/stats',
    '/friends',
    '/profile',
    '/practice',
    '/tools/metronome',
    '/tools/tuner',
    '/login-help',
    '/user',
    '/authx',
  ])('%s requires a session', (path) => expect(isPublicPath(path)).toBe(false))
})

describe('sanitizeNext dot-segment bypass (verify T4.1b)', () => {
  it.each(['/..//evil.com', '/.//evil.com', '/a/..//evil.com', '/%2e%2e//evil.com', '/x/../..//evil.com'])(
    'never returns a protocol-relative path: %s',
    (value) => {
      expect(sanitizeNext(value).startsWith('//')).toBe(false)
      expect(sanitizeNext(value)).toBe('/')
    },
  )
})

describe('sanitizeNext', () => {
  it('keeps same-origin paths', () => {
    expect(sanitizeNext('/stats?range=7d')).toBe('/stats?range=7d')
  })

  it.each([null, undefined, '', 'https://evil.test', '//evil.test', '/\\evil.test', 'stats'])('rejects %j', (value) => {
    expect(sanitizeNext(value)).toBe('/')
  })

  // The URL parser strips tab/CR/LF, so `/\t/evil.test` would resolve to host evil.test.
  it.each(['/\t/evil.test', '/\n/evil.test', '/\r/evil.test', '/\u0000/evil.test', '/ /evil.test'])(
    'rejects control characters and whitespace %j',
    (value) => {
      expect(sanitizeNext(value)).toBe('/')
    },
  )

  it('keeps the hash of a same-origin path', () => {
    expect(sanitizeNext('/stats?range=7d#focus')).toBe('/stats?range=7d#focus')
  })
})

describe('buildLoginRedirect', () => {
  it('encodes the original target in `next`', () => {
    expect(buildLoginRedirect('/stats', '?range=7d')).toBe('/login?next=%2Fstats%3Frange%3D7d')
  })

  it('omits `next` for the root', () => {
    expect(buildLoginRedirect('/', '')).toBe('/login')
  })
})
