import { describe, expect, it } from 'vitest'
import { ApiError } from '@/lib/api/errors'
import { classifyRequestError, isTransientItemCode, tokenSubject } from './classify'

const api = (status: number, code = `HTTP_${status}`) => new ApiError({ status, code, message: `m${status}` })

describe('classifyRequestError', () => {
  it.each([0, 500, 502, 503, 504, 408, 429])('%i is retried later', (status) => {
    expect(classifyRequestError(api(status)).kind).toBe('retry')
  })

  it('a 401 pauses sync and keeps the data', () => {
    expect(classifyRequestError(api(401, 'UNAUTHORIZED')).kind).toBe('auth')
  })

  it.each([400, 403, 404, 409, 413, 422])('%i is a refusal that needs attention (never retried)', (status) => {
    expect(classifyRequestError(api(status)).kind).toBe('attention')
  })

  it('keeps the server code and message, bounded', () => {
    const failure = classifyRequestError(
      new ApiError({ status: 422, code: 'SESSION_IN_FUTURE', message: 'x'.repeat(900) }),
    )
    expect(failure.error.code).toBe('SESSION_IN_FUTURE')
    expect(failure.error.message).toHaveLength(300)
  })

  it('an unknown error is retried (the data is not known to be bad)', () => {
    expect(classifyRequestError(new TypeError('boom')).kind).toBe('retry')
    expect(classifyRequestError('weird').error.code).toBe('UNKNOWN')
  })
})

describe('isTransientItemCode', () => {
  it('only moment-related codes are transient', () => {
    expect(isTransientItemCode('SERVICE_UNAVAILABLE')).toBe(true)
    expect(isTransientItemCode('VALIDATION_ERROR')).toBe(false)
    expect(isTransientItemCode('INSTRUMENT_NOT_ALLOWED')).toBe(false)
  })
})

describe('tokenSubject', () => {
  const jwt = (claims: object) =>
    `h.${btoa(JSON.stringify(claims)).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_')}.s`
  it('reads sub from a base64url payload', () => {
    expect(tokenSubject(jwt({ sub: 'user-1', aud: 'authenticated' }))).toBe('user-1')
  })
  it('returns null for anything that is not a JWT with a string sub', () => {
    expect(tokenSubject(undefined)).toBeNull()
    expect(tokenSubject('')).toBeNull()
    expect(tokenSubject('nope')).toBeNull()
    expect(tokenSubject('a.%%%.c')).toBeNull()
    expect(tokenSubject(jwt({ sub: 42 }))).toBeNull()
  })
})
