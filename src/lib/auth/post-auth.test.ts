import { describe, expect, it } from 'vitest'
import { nextFromSearchParams, resolvePostAuthPath, withNext } from './post-auth'

describe('resolvePostAuthPath', () => {
  it('goes to a safe next path', () => {
    expect(resolvePostAuthPath('/stats?range=7d')).toBe('/stats?range=7d')
  })

  it.each([undefined, null, '', '//evil.com', 'https://evil.com', '/\\evil.com', '/\t/evil.com'])(
    'falls back to / for %j',
    (next) => {
      expect(resolvePostAuthPath(next)).toBe('/')
    },
  )
})

describe('nextFromSearchParams', () => {
  it('takes the first value of a repeated param and sanitises it', () => {
    expect(nextFromSearchParams(['/stats', '/friends'])).toBe('/stats')
    expect(nextFromSearchParams('//evil.com')).toBe('/')
    expect(nextFromSearchParams(undefined)).toBe('/')
  })
})

describe('withNext', () => {
  it('carries a non-default next and omits the default', () => {
    expect(withNext('/register', '/stats?x=1')).toBe('/register?next=%2Fstats%3Fx%3D1')
    expect(withNext('/register', '/')).toBe('/register')
  })
})
