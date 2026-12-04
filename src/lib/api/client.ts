import { ApiError, parseApiError } from './errors'

export type AccessTokenProvider = () => string | null | undefined | Promise<string | null | undefined>

export type ApiClientOptions = {
  baseUrl: string
  getAccessToken: AccessTokenProvider
  /** Injectable for tests; defaults to the global `fetch`. */
  fetch?: typeof fetch
}

export type RequestOptions = {
  query?: Record<string, string | number | boolean | undefined>
  signal?: AbortSignal
  headers?: HeadersInit
}

async function readBody(response: Response): Promise<unknown> {
  const text = await response.text()
  if (!text) return undefined
  try {
    return JSON.parse(text) as unknown
  } catch {
    return text
  }
}

function buildUrl(baseUrl: string, path: string, query: RequestOptions['query']): string {
  const url = `${baseUrl.replace(/\/+$/, '')}/${path.replace(/^\/+/, '')}`
  if (!query) return url
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined) params.set(key, String(value))
  }
  const qs = params.toString()
  return qs ? `${url}?${qs}` : url
}

export function createApiClient({ baseUrl, getAccessToken, fetch: fetchImpl }: ApiClientOptions) {
  async function request<T>(method: string, path: string, body?: unknown, options: RequestOptions = {}): Promise<T> {
    const headers = new Headers(options.headers)
    headers.set('accept', 'application/json')
    const token = await getAccessToken()
    if (token) headers.set('authorization', `Bearer ${token}`)
    if (body !== undefined) headers.set('content-type', 'application/json')

    let response: Response
    try {
      response = await (fetchImpl ?? fetch)(buildUrl(baseUrl, path, options.query), {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: options.signal,
      })
    } catch (cause) {
      if (cause instanceof DOMException && cause.name === 'AbortError') throw cause
      throw new ApiError({ status: 0, code: 'NETWORK_ERROR', message: 'Network request failed', details: cause })
    }

    const payload = await readBody(response)
    if (!response.ok) throw parseApiError(response.status, payload)
    return payload as T
  }

  return {
    request,
    get: <T>(path: string, options?: RequestOptions) => request<T>('GET', path, undefined, options),
    post: <T>(path: string, body?: unknown, options?: RequestOptions) => request<T>('POST', path, body, options),
    put: <T>(path: string, body?: unknown, options?: RequestOptions) => request<T>('PUT', path, body, options),
    patch: <T>(path: string, body?: unknown, options?: RequestOptions) => request<T>('PATCH', path, body, options),
    delete: <T>(path: string, options?: RequestOptions) => request<T>('DELETE', path, undefined, options),
  }
}

export type ApiClient = ReturnType<typeof createApiClient>
