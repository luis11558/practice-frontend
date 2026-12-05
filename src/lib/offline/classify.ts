import { ApiError } from '@/lib/api/errors'
import type { OutboxError } from './schemas'

/**
 * - `retry`: nothing is wrong with the data (offline, 5xx, timeout, 429): try again later with backoff.
 * - `auth`: 401. The queue is kept and sync pauses until the user signs in again.
 * - `attention`: the server refused this item (4xx): retrying cannot fix it, so it waits for the user.
 */
export type FailureKind = 'retry' | 'auth' | 'attention'

export type Failure = { kind: FailureKind; error: OutboxError }

const clip = (value: string, max: number) => (value.length > max ? value.slice(0, max) : value)

/** Classifies a failed request (thrown by the API client, or any other error from the transport). */
export function classifyRequestError(error: unknown): Failure {
  if (error instanceof ApiError) {
    const info = { code: clip(error.code, 80), message: clip(error.message, 300) }
    if (error.status === 401) return { kind: 'auth', error: info }
    if (error.status === 0 || error.status >= 500 || error.status === 408 || error.status === 429) {
      return { kind: 'retry', error: info }
    }
    return { kind: 'attention', error: info }
  }
  // Unknown failure (fetch aborted, parsing bug...): the data is not known to be bad, so keep it and back off.
  return {
    kind: 'retry',
    error: { code: 'UNKNOWN', message: error instanceof Error ? clip(error.message, 300) : 'Unknown error' },
  }
}

/** Item-level error codes that are about the moment, not the data. None today; kept explicit so the rule is visible. */
const TRANSIENT_ITEM_CODES: ReadonlySet<string> = new Set(['SERVICE_UNAVAILABLE', 'RATE_LIMITED'])

export function isTransientItemCode(code: string): boolean {
  return TRANSIENT_ITEM_CODES.has(code)
}

/** Reads the `sub` claim of a JWT without verifying it (the API verifies it); `null` when it is not a JWT. */
export function tokenSubject(token: string | null | undefined): string | null {
  const part = token?.split('.')[1]
  if (!part) return null
  try {
    const json = atob(
      part
        .replace(/-/g, '+')
        .replace(/_/g, '/')
        .padEnd(Math.ceil(part.length / 4) * 4, '='),
    )
    const sub = (JSON.parse(json) as { sub?: unknown }).sub
    return typeof sub === 'string' ? sub : null
  } catch {
    return null
  }
}
