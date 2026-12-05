/** Keys under `auth.errors.*` in the message catalogs. Never expose raw provider messages to the UI. */
export type AuthErrorKey =
  | 'invalidCredentials'
  | 'emailNotConfirmed'
  | 'rateLimit'
  | 'network'
  | 'weakPassword'
  | 'samePassword'
  | 'googleDisabled'
  | 'invalidLink'
  | 'callbackFailed'
  | 'generic'

const ERROR_KEYS: readonly AuthErrorKey[] = [
  'invalidCredentials',
  'emailNotConfirmed',
  'rateLimit',
  'network',
  'weakPassword',
  'samePassword',
  'googleDisabled',
  'invalidLink',
  'callbackFailed',
  'generic',
]

/** Reads the `?error=` query param set by our own redirects; anything unknown is ignored (no reflected text). */
export function parseErrorParam(value: string | string[] | undefined | null): AuthErrorKey | undefined {
  return ERROR_KEYS.find((key) => key === value)
}

type ErrorLike = { code?: unknown; status?: unknown; name?: unknown }

/**
 * Maps a Supabase Auth error (or a thrown fetch failure) to a localized message key.
 * Registration never maps "user already exists" to an error: see `register` in `actions.ts`.
 */
export function mapAuthError(error: unknown): AuthErrorKey {
  if (error instanceof TypeError) return 'network'
  if (typeof error !== 'object' || error === null) return 'generic'
  const { code, status, name } = error as ErrorLike

  switch (code) {
    case 'invalid_credentials':
      return 'invalidCredentials'
    case 'email_not_confirmed':
      return 'emailNotConfirmed'
    case 'over_request_rate_limit':
    case 'over_email_send_rate_limit':
    case 'over_sms_send_rate_limit':
      return 'rateLimit'
    case 'weak_password':
      return 'weakPassword'
    case 'same_password':
      return 'samePassword'
  }

  if (status === 429) return 'rateLimit'
  if (status === 0 || name === 'AuthRetryableFetchError') return 'network'
  return 'generic'
}
