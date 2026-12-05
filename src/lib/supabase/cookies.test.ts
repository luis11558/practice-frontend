import { describe, expect, it } from 'vitest'
import { applyCookieSecurity, isHttpsRequest } from './cookies'

describe('isHttpsRequest', () => {
  it('trusts the first x-forwarded-proto hop (Vercel terminates TLS)', () => {
    expect(isHttpsRequest('https', 'http:')).toBe(true)
    expect(isHttpsRequest('https, http', 'http:')).toBe(true)
    expect(isHttpsRequest('http', 'https:')).toBe(false)
  })

  it('falls back to the URL protocol', () => {
    expect(isHttpsRequest(null, 'https:')).toBe(true)
    expect(isHttpsRequest(undefined, 'http:')).toBe(false)
    expect(isHttpsRequest(null, undefined)).toBe(false)
  })
})

describe('applyCookieSecurity', () => {
  const opts = { path: '/', sameSite: 'lax' as const, maxAge: 400 }

  it('adds Secure on HTTPS and keeps every other option', () => {
    expect(applyCookieSecurity(opts, true)).toEqual({ ...opts, secure: true })
  })

  it('leaves options untouched on plain http (local next start)', () => {
    expect(applyCookieSecurity(opts, false)).toEqual(opts)
  })

  it('does not mutate its input', () => {
    applyCookieSecurity(opts, true)
    expect(opts).toEqual({ path: '/', sameSite: 'lax', maxAge: 400 })
  })
})
