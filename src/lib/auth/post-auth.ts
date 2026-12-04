import { sanitizeNext } from './routes'

/**
 * Single place that decides where a freshly authenticated user lands (login, confirm, OAuth callback).
 * Every post-auth redirect goes through `sanitizeNext`.
 *
 * SEAM (T4.1c): users whose `profiles.onboarding_completed_at` is null must be sent to `/onboarding`
 * from here, before honouring `next`. Not implemented in T4.1b on purpose.
 */
export function resolvePostAuthPath(next: string | null | undefined): string {
  return sanitizeNext(next)
}

/** `?next=` from a page's `searchParams` (string | string[] | undefined) → safe path. */
export function nextFromSearchParams(value: string | string[] | undefined): string {
  return resolvePostAuthPath(Array.isArray(value) ? value[0] : value)
}

/** Keeps a non-default `next` when moving between login and register. */
export function withNext(path: string, next: string): string {
  return next === '/' ? path : `${path}?next=${encodeURIComponent(next)}`
}
