/** Pure rules of the Friends screen (T4.11, doc §12). The database functions of migration 16 own the real rules. */
import { ApiError } from '@/lib/api/errors'

export const SEARCH_MIN = 3
export const SEARCH_LIMIT = 10
export const SEARCH_DEBOUNCE_MS = 300

/** Same alphabet and length as `profiles_nickname_format` (the server validates again and lower-cases). */
const SEARCH_PATTERN = /^[a-z0-9_.]{3,20}$/

export type SearchIssue = 'short' | 'format'

/** What is sent to the API: trimmed, one leading `@` dropped, lower-case. */
export function normalizeSearch(value: string): string {
  return value.trim().replace(/^@/, '').toLowerCase()
}

export function searchIssue(query: string): SearchIssue | null {
  if (query.length < SEARCH_MIN) return 'short'
  return SEARCH_PATTERN.test(query) ? null : 'format'
}

/** Codes the API can answer for a friend action; each has a message in `friends.errors`. */
const CODES = [
  'CANNOT_REQUEST_SELF',
  'USER_NOT_FOUND',
  'FRIEND_REQUEST_NOT_FOUND',
  'FRIENDSHIP_NOT_FOUND',
  'ALREADY_FRIENDS',
  'INCOMING_REQUEST_PENDING',
  'NOT_ADDRESSEE',
  'NOT_REQUESTER',
  'REQUEST_NOT_PENDING',
  'REQUEST_COOLDOWN',
  'ONBOARDING_REQUIRED',
  'RATE_LIMITED',
  'FRIEND_QUERY_INVALID',
] as const
const KNOWN_CODES: ReadonlySet<string> = new Set(CODES)

export type FriendErrorKey = 'network' | 'unauthorized' | 'generic' | (typeof CODES)[number]

/** Catalog key for an error: the user always reads a localized sentence, never the raw server message. */
export function friendErrorKey(error: unknown): FriendErrorKey {
  if (error instanceof ApiError) {
    if (error.status === 0) return 'network'
    if (error.status === 401) return 'unauthorized'
    if (KNOWN_CODES.has(error.code)) return error.code as FriendErrorKey
  }
  return 'generic'
}

const STALE_CODES = new Set([
  'FRIEND_REQUEST_NOT_FOUND',
  'REQUEST_NOT_PENDING',
  'FRIENDSHIP_NOT_FOUND',
  'ALREADY_FRIENDS',
  'INCOMING_REQUEST_PENDING',
])

/** The screen showed something that is no longer true (the other person acted first): refetch, do not retry. */
export function isStaleStateError(error: unknown): boolean {
  return error instanceof ApiError && STALE_CODES.has(error.code)
}
