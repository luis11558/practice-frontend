import { describe, expect, it } from 'vitest'
import {
  classifyRequest,
  isCacheableResponse,
  isStaticAsset,
  OFFLINE_URL,
  RUNTIME_CACHE_PREFIX,
  STATIC_CACHE,
  staleRuntimeCaches,
} from './sw-policy'

const ORIGIN = 'https://app.example'
const req = (url: string, init: { method?: string; mode?: string; headers?: Record<string, string> } = {}) =>
  classifyRequest({
    url,
    method: init.method ?? 'GET',
    mode: init.mode ?? 'no-cors',
    headers: new Headers(init.headers),
    origin: ORIGIN,
  })

describe('classifyRequest (strict allow-list)', () => {
  it('caches only same-origin GETs of public build output', () => {
    expect(req(`${ORIGIN}/_next/static/chunks/app.js`)).toBe('static')
    expect(req(`${ORIGIN}/_next/static/media/geist.woff2`)).toBe('static')
    expect(req(`${ORIGIN}/icons/icon-192.png`)).toBe('static')
  })

  it('never caches API calls, auth, images optimizer or any other path', () => {
    for (const path of [
      '/v1/dashboard',
      '/v1/sessions/sync',
      '/auth/callback',
      '/auth/confirm',
      '/_next/image?url=%2Fa.png',
      '/api/x',
      '/login',
      '/',
      '/profile',
      '/manifest.webmanifest',
      '/serwist/sw.js',
    ]) {
      expect(req(`${ORIGIN}${path}`)).toBe('network-only')
    }
  })

  it('never touches other origins: the API on another host, Supabase, third parties', () => {
    expect(req('http://localhost:8000/v1/dashboard')).toBe('network-only')
    expect(req('http://localhost:54321/auth/v1/token')).toBe('network-only')
    expect(req('https://evil.example/_next/static/x.js')).toBe('network-only')
    expect(req(`${ORIGIN}.evil.example/_next/static/x.js`)).toBe('network-only')
  })

  it('never caches anything but GET', () => {
    for (const method of ['POST', 'PUT', 'PATCH', 'DELETE']) {
      expect(req(`${ORIGIN}/_next/static/chunks/app.js`, { method })).toBe('network-only')
    }
  })

  it('navigations are their own kind (network, then the offline page); they are never cached', () => {
    expect(req(`${ORIGIN}/practice`, { mode: 'navigate' })).toBe('navigation')
    expect(req(`${ORIGIN}/profile`, { mode: 'navigate' })).toBe('navigation')
  })

  it('Next RSC and prefetch requests carry private page data: network only', () => {
    expect(req(`${ORIGIN}/stats?_rsc=abc`)).toBe('network-only')
    expect(req(`${ORIGIN}/stats`, { headers: { RSC: '1' } })).toBe('network-only')
    expect(req(`${ORIGIN}/_next/static/x.js`, { headers: { 'Next-Router-Prefetch': '1' } })).toBe('network-only')
    expect(req(`${ORIGIN}/stats?_rsc=abc`, { mode: 'navigate' })).toBe('network-only')
  })

  it('a malformed URL is network-only', () => {
    expect(req('not a url')).toBe('network-only')
  })

  it('isStaticAsset matches by prefix only', () => {
    expect(isStaticAsset('/_next/static/a.js')).toBe(true)
    expect(isStaticAsset('/_next/static')).toBe(false)
    expect(isStaticAsset('/x/_next/static/a.js')).toBe(false)
  })
})

describe('isCacheableResponse', () => {
  const res = (status: number, headers: Record<string, string> = {}, type = 'basic') => ({
    status,
    type,
    headers: new Headers(headers),
  })

  it('accepts a plain 200 from this origin', () => {
    expect(isCacheableResponse(res(200))).toBe(true)
    expect(isCacheableResponse(res(200, { 'cache-control': 'public, max-age=31536000, immutable' }))).toBe(true)
  })

  it('refuses no-store and private responses (they mark per-user data)', () => {
    expect(isCacheableResponse(res(200, { 'cache-control': 'no-store' }))).toBe(false)
    expect(
      isCacheableResponse(res(200, { 'cache-control': 'private, no-cache, no-store, max-age=0, must-revalidate' })),
    ).toBe(false)
    expect(isCacheableResponse(res(200, { 'Cache-Control': 'Private' }))).toBe(false)
  })

  it('refuses errors, redirects, partial and opaque/cross-origin responses, and Vary: *', () => {
    for (const status of [204, 206, 301, 304, 401, 404, 500]) expect(isCacheableResponse(res(status))).toBe(false)
    expect(isCacheableResponse(res(200, {}, 'opaque'))).toBe(false)
    expect(isCacheableResponse(res(200, {}, 'cors'))).toBe(false)
    expect(isCacheableResponse(res(200, { vary: 'Accept, *' }))).toBe(false)
  })
})

describe('cache versioning', () => {
  it('on activate, runtime caches of older versions are removed and the current one (and foreign caches) stay', () => {
    const names = [
      `${RUNTIME_CACHE_PREFIX}static-v0`,
      STATIC_CACHE,
      `${RUNTIME_CACHE_PREFIX}old-thing`,
      'serwist-precache-v2',
      'other-app',
    ]
    expect(staleRuntimeCaches(names)).toEqual([`${RUNTIME_CACHE_PREFIX}static-v0`, `${RUNTIME_CACHE_PREFIX}old-thing`])
  })

  it('the offline fallback is a fixed, public path', () => {
    expect(OFFLINE_URL).toBe('/~offline')
  })
})
