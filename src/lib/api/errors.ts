/** Error envelope returned by the backend: `{ "error": { "code", "message", "details" } }`. */
export class ApiError extends Error {
  readonly status: number
  readonly code: string
  readonly details: unknown

  constructor(init: { status: number; code: string; message: string; details?: unknown }) {
    super(init.message)
    this.name = 'ApiError'
    this.status = init.status
    this.code = init.code
    this.details = init.details
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

/** Builds an `ApiError` from a response status and its (already decoded) body. */
export function parseApiError(status: number, body: unknown): ApiError {
  if (isRecord(body) && isRecord(body.error)) {
    const { code, message, details } = body.error
    if (typeof code === 'string' && typeof message === 'string') {
      return new ApiError({ status, code, message, details })
    }
  }
  return new ApiError({ status, code: `HTTP_${status}`, message: `Request failed with status ${status}` })
}
