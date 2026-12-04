import { describe, expect, it } from 'vitest'
import { ApiError } from '@/lib/api/errors'
import { friendErrorKey, isStaleStateError, normalizeSearch, searchIssue } from './rules'

describe('normalizeSearch', () => {
  it('trims, drops one leading @ and lower-cases', () => {
    expect(normalizeSearch('  @Ana.Cello ')).toBe('ana.cello')
    expect(normalizeSearch('@@ana')).toBe('@ana')
  })
})

describe('searchIssue', () => {
  it('needs 3 to 20 nickname characters, like the server', () => {
    expect(searchIssue('')).toBe('short')
    expect(searchIssue('an')).toBe('short')
    expect(searchIssue('ana')).toBeNull()
    expect(searchIssue('a'.repeat(20))).toBeNull()
    expect(searchIssue('a'.repeat(21))).toBe('format')
    expect(searchIssue('ana lopez')).toBe('format')
    expect(searchIssue('ana%')).toBe('format')
    expect(searchIssue('ñandú')).toBe('format')
  })
})

describe('friendErrorKey', () => {
  const api = (status: number, code: string) => new ApiError({ status, code, message: 'x' })
  it('maps the API codes to catalog keys and never leaks the raw message', () => {
    expect(friendErrorKey(new ApiError({ status: 0, code: 'NETWORK_ERROR', message: 'x' }))).toBe('network')
    expect(friendErrorKey(api(429, 'RATE_LIMITED'))).toBe('RATE_LIMITED')
    expect(friendErrorKey(api(404, 'USER_NOT_FOUND'))).toBe('USER_NOT_FOUND')
    expect(friendErrorKey(api(409, 'REQUEST_COOLDOWN'))).toBe('REQUEST_COOLDOWN')
    expect(friendErrorKey(api(401, 'UNAUTHORIZED'))).toBe('unauthorized')
  })
  it('falls back to a generic message for anything else', () => {
    expect(friendErrorKey(api(500, 'INTERNAL_ERROR'))).toBe('generic')
    expect(friendErrorKey(api(409, 'SOMETHING_NEW'))).toBe('generic')
    expect(friendErrorKey(new Error('boom'))).toBe('generic')
    expect(friendErrorKey(null)).toBe('generic')
  })
})

describe('isStaleStateError', () => {
  it('is true when the screen showed something that is no longer true (refetch instead of retrying)', () => {
    for (const code of [
      'FRIEND_REQUEST_NOT_FOUND',
      'REQUEST_NOT_PENDING',
      'FRIENDSHIP_NOT_FOUND',
      'ALREADY_FRIENDS',
      'INCOMING_REQUEST_PENDING',
    ])
      expect(isStaleStateError(new ApiError({ status: 409, code, message: 'x' }))).toBe(true)
    expect(isStaleStateError(new ApiError({ status: 429, code: 'RATE_LIMITED', message: 'x' }))).toBe(false)
    expect(isStaleStateError(new Error('x'))).toBe(false)
  })
})
