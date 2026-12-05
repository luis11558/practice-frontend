import { describe, expect, it } from 'vitest'
import { mapAuthError, parseErrorParam } from './errors'

describe('mapAuthError', () => {
  it.each([
    [{ code: 'invalid_credentials', status: 400 }, 'invalidCredentials'],
    [{ code: 'email_not_confirmed', status: 400 }, 'emailNotConfirmed'],
    [{ code: 'over_request_rate_limit', status: 429 }, 'rateLimit'],
    [{ code: 'over_email_send_rate_limit', status: 429 }, 'rateLimit'],
    [{ status: 429 }, 'rateLimit'],
    [{ code: 'weak_password', status: 422 }, 'weakPassword'],
    [{ code: 'same_password', status: 422 }, 'samePassword'],
    [{ code: 'signup_disabled', status: 422 }, 'generic'],
    [{ name: 'AuthRetryableFetchError', status: 0 }, 'network'],
    [{ status: 0 }, 'network'],
    [{ status: 500 }, 'generic'],
    [{}, 'generic'],
  ])('maps %j to %s', (error, expected) => {
    expect(mapAuthError(error)).toBe(expected)
  })

  it('maps a thrown fetch TypeError to network', () => {
    expect(mapAuthError(new TypeError('fetch failed'))).toBe('network')
  })

  it('maps non-objects to generic', () => {
    expect(mapAuthError(undefined)).toBe('generic')
    expect(mapAuthError('boom')).toBe('generic')
  })
})

describe('parseErrorParam', () => {
  it('accepts known keys only', () => {
    expect(parseErrorParam('callbackFailed')).toBe('callbackFailed')
    expect(parseErrorParam('<script>')).toBeUndefined()
    expect(parseErrorParam(['rateLimit'])).toBeUndefined()
    expect(parseErrorParam(undefined)).toBeUndefined()
  })
})
