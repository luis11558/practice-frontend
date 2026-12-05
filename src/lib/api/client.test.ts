import { describe, expect, it, vi } from 'vitest'
import { ApiError } from './errors'
import { createApiClient } from './client'

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })
}

describe('createApiClient', () => {
  it('sends the Bearer token and parses JSON', async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ ok: true }))
    const api = createApiClient({
      baseUrl: 'http://api.test/',
      getAccessToken: () => 'tkn',
      fetch: fetchMock,
    })

    await expect(api.get<{ ok: boolean }>('/v1/me')).resolves.toEqual({ ok: true })

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(url).toBe('http://api.test/v1/me')
    expect(new Headers(init.headers).get('authorization')).toBe('Bearer tkn')
  })

  it('omits Authorization without a token and serialises JSON bodies', async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ id: 1 }, 201))
    const api = createApiClient({ baseUrl: 'http://api.test', getAccessToken: () => null, fetch: fetchMock })

    await api.post('/v1/sessions', { a: 1 })

    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    const headers = new Headers(init.headers)
    expect(headers.get('authorization')).toBeNull()
    expect(headers.get('content-type')).toBe('application/json')
    expect(init.method).toBe('POST')
    expect(init.body).toBe('{"a":1}')
  })

  it('throws a typed ApiError from the error envelope', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(jsonResponse({ error: { code: 'NICKNAME_TAKEN', message: 'Taken', details: {} } }, 409))
    const api = createApiClient({ baseUrl: 'http://api.test', getAccessToken: () => 't', fetch: fetchMock })

    const error = await api.get('/v1/x').catch((e: unknown) => e)
    expect(error).toBeInstanceOf(ApiError)
    expect((error as ApiError).code).toBe('NICKNAME_TAKEN')
    expect((error as ApiError).status).toBe(409)
  })

  it('wraps network failures as NETWORK_ERROR with status 0', async () => {
    const fetchMock = vi.fn().mockRejectedValue(new TypeError('Failed to fetch'))
    const api = createApiClient({ baseUrl: 'http://api.test', getAccessToken: () => null, fetch: fetchMock })

    const error = await api.get('/v1/x').catch((e: unknown) => e)
    expect(error).toBeInstanceOf(ApiError)
    expect((error as ApiError).code).toBe('NETWORK_ERROR')
    expect((error as ApiError).status).toBe(0)
  })

  it('returns undefined for 204 responses', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 204 }))
    const api = createApiClient({ baseUrl: 'http://api.test', getAccessToken: () => null, fetch: fetchMock })
    await expect(api.delete('/v1/x')).resolves.toBeUndefined()
  })
})
