import { describe, expect, it } from 'vitest'
import { resolveOrigin } from './origin'

const h = (o: Record<string, string>) => new Headers(o)

describe('resolveOrigin', () => {
  it('prefers the Origin header', () => {
    expect(resolveOrigin(h({ origin: 'https://app.example.com', host: 'x' }))).toBe('https://app.example.com')
  })

  it('falls back to forwarded host and proto', () => {
    expect(resolveOrigin(h({ 'x-forwarded-host': 'app.example.com', 'x-forwarded-proto': 'https' }))).toBe(
      'https://app.example.com',
    )
  })

  it('falls back to host over http', () => {
    expect(resolveOrigin(h({ host: 'localhost:3000' }))).toBe('http://localhost:3000')
  })

  it('ignores a malformed Origin', () => {
    expect(resolveOrigin(h({ origin: 'javascript:alert(1)', host: 'localhost:3000' }))).toBe('http://localhost:3000')
  })

  it('returns null with no usable header', () => {
    expect(resolveOrigin(h({}))).toBeNull()
  })
})
