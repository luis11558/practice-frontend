export const BACKOFF_BASE_MS = 1_000
export const BACKOFF_MAX_MS = 5 * 60_000

/**
 * Wait before the next retry after `failures` consecutive failures: 1 s, 2 s, 4 s … capped at 5 min, with
 * "equal jitter" (half fixed, half random) so many devices coming back online do not hit the API together.
 * `random` is injectable (returns [0, 1)).
 */
export function backoffDelayMs(failures: number, random: () => number = Math.random): number {
  const exponent = Math.min(Math.max(failures, 1) - 1, 20)
  const ceiling = Math.min(BACKOFF_MAX_MS, BACKOFF_BASE_MS * 2 ** exponent)
  return Math.round(ceiling / 2 + (ceiling / 2) * random())
}
