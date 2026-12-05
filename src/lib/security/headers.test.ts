import { describe, expect, it } from 'vitest'
import { buildCsp, generateNonce, serviceWorkerHeaders, staticSecurityHeaders } from './headers'

const base = {
  nonce: 'NONCE123',
  isProduction: true,
  supabaseUrl: 'https://abc.supabase.co',
  apiUrl: 'https://api.practice.app',
}

const directive = (csp: string, name: string) =>
  csp
    .split(';')
    .map((s) => s.trim())
    .find((s) => s.startsWith(`${name} `) || s === name)

describe('buildCsp', () => {
  it('locks scripts to self + nonce + strict-dynamic, with no unsafe-inline or unsafe-eval in production', () => {
    const script = directive(buildCsp(base), 'script-src')
    expect(script).toBe("script-src 'self' 'nonce-NONCE123' 'strict-dynamic'")
  })

  it('allows unsafe-eval only outside production (React dev tooling)', () => {
    expect(directive(buildCsp({ ...base, isProduction: false }), 'script-src')).toContain("'unsafe-eval'")
  })

  it('denies framing, objects and foreign bases', () => {
    const csp = buildCsp(base)
    expect(directive(csp, 'frame-ancestors')).toBe("frame-ancestors 'none'")
    expect(directive(csp, 'object-src')).toBe("object-src 'none'")
    expect(directive(csp, 'base-uri')).toBe("base-uri 'self'")
    expect(directive(csp, 'default-src')).toBe("default-src 'self'")
  })

  it('limits connect-src to self, Supabase (http + websocket) and the API', () => {
    expect(directive(buildCsp(base), 'connect-src')).toBe(
      "connect-src 'self' https://abc.supabase.co wss://abc.supabase.co https://api.practice.app",
    )
  })

  it('uses ws:// for a local http Supabase', () => {
    expect(directive(buildCsp({ ...base, supabaseUrl: 'http://localhost:54321' }), 'connect-src')).toContain(
      'ws://localhost:54321',
    )
  })

  it('allows the microphone worklets and blobs the tuner needs, without wildcards', () => {
    const csp = buildCsp(base)
    expect(directive(csp, 'worker-src')).toBe("worker-src 'self' blob:")
    expect(directive(csp, 'media-src')).toBe("media-src 'self' blob:")
    expect(csp).not.toMatch(/\*/)
  })

  it('upgrades insecure requests only in production', () => {
    expect(buildCsp(base)).toContain('upgrade-insecure-requests')
    expect(buildCsp({ ...base, isProduction: false })).not.toContain('upgrade-insecure-requests')
  })

  it('upgrades insecure requests only when the request itself is HTTPS (next start on http must keep working)', () => {
    expect(buildCsp({ ...base, isHttps: true })).toContain('upgrade-insecure-requests')
    expect(buildCsp({ ...base, isHttps: false })).not.toContain('upgrade-insecure-requests')
    expect(buildCsp({ ...base, isProduction: false, isHttps: true })).not.toContain('upgrade-insecure-requests')
  })

  it('never emits a newline (header-safe)', () => {
    expect(buildCsp(base)).not.toMatch(/[\r\n]/)
  })
})

describe('generateNonce', () => {
  it('returns unpredictable base64 values', () => {
    const a = generateNonce()
    const b = generateNonce()
    expect(a).not.toBe(b)
    expect(a).toMatch(/^[A-Za-z0-9+/]+=*$/)
    expect(a.length).toBeGreaterThanOrEqual(22)
  })
})

describe('staticSecurityHeaders', () => {
  const asMap = (production: boolean) =>
    Object.fromEntries(staticSecurityHeaders({ isProduction: production }).map((h) => [h.key, h.value]))

  it('always sets nosniff, referrer and permissions policies', () => {
    const headers = asMap(false)
    expect(headers['X-Content-Type-Options']).toBe('nosniff')
    expect(headers['Referrer-Policy']).toBe('strict-origin-when-cross-origin')
    expect(headers['Permissions-Policy']).toBe(
      'microphone=(self), camera=(), geolocation=(), payment=(), usb=(), interest-cohort=()',
    )
  })

  it('sends HSTS only in production', () => {
    expect(asMap(false)['Strict-Transport-Security']).toBeUndefined()
    expect(asMap(true)['Strict-Transport-Security']).toBe('max-age=63072000; includeSubDomains')
  })
})

describe('serviceWorkerHeaders', () => {
  const asMap = () => Object.fromEntries(serviceWorkerHeaders().map((h) => [h.key, h.value]))

  it('never lets the browser or the CDN keep a stale worker', () => {
    expect(asMap()['Cache-Control']).toBe('public, max-age=0, must-revalidate')
  })

  it('allows the root scope for a worker served from /serwist/', () => {
    expect(asMap()['Service-Worker-Allowed']).toBe('/')
  })
})
