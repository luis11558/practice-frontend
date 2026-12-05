import { describe, expect, it } from 'vitest'
import { applySessionMode, SESSION_MODE_COOKIE } from './session-mode'

describe('applySessionMode', () => {
  const opts = { path: '/', maxAge: 400, expires: new Date(0), sameSite: 'lax' as const }

  it('keeps persistent options when the marker is absent', () => {
    expect(applySessionMode(opts, undefined)).toEqual(opts)
  })

  it('drops maxAge and expires for a browser-session login', () => {
    const out = applySessionMode(opts, 'session')
    expect(out).toEqual({ path: '/', sameSite: 'lax' })
  })

  it('does not drop them for removal (maxAge 0)', () => {
    expect(applySessionMode({ ...opts, maxAge: 0 }, 'session')).toMatchObject({ maxAge: 0 })
  })

  it('exposes the marker cookie name', () => {
    expect(SESSION_MODE_COOKIE).toBe('practice-session-mode')
  })
})
