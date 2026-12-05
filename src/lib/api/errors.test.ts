import { describe, expect, it } from 'vitest'
import { ApiError, parseApiError } from './errors'

describe('parseApiError', () => {
  it('parses the backend error envelope', () => {
    const err = parseApiError(409, {
      error: { code: 'SESSION_DUPLICATE', message: 'Duplicate session', details: { client_id: 'abc' } },
    })
    expect(err).toBeInstanceOf(ApiError)
    expect(err.status).toBe(409)
    expect(err.code).toBe('SESSION_DUPLICATE')
    expect(err.message).toBe('Duplicate session')
    expect(err.details).toEqual({ client_id: 'abc' })
  })

  it('defaults details to undefined when absent', () => {
    const err = parseApiError(404, { error: { code: 'NOT_FOUND', message: 'Nope' } })
    expect(err.details).toBeUndefined()
  })

  it('falls back to HTTP_<status> when the body is not an envelope', () => {
    const err = parseApiError(502, '<html>Bad gateway</html>')
    expect(err.code).toBe('HTTP_502')
    expect(err.status).toBe(502)
    expect(err.details).toBeUndefined()
  })

  it('falls back when the envelope is malformed', () => {
    const err = parseApiError(500, { error: { code: 42 } })
    expect(err.code).toBe('HTTP_500')
  })

  it('handles a null body', () => {
    expect(parseApiError(401, null).code).toBe('HTTP_401')
  })
})
