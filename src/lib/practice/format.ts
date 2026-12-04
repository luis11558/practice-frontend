/** Compact, language-neutral duration: `47 min 52 s`, `1 h 05 min`, `30 s`. */
export function formatShortDuration(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds))
  const hours = Math.floor(safe / 3600)
  const minutes = Math.floor((safe % 3600) / 60)
  const seconds = safe % 60
  if (hours > 0) return `${hours} h ${String(minutes).padStart(2, '0')} min`
  if (minutes > 0) return seconds > 0 ? `${minutes} min ${String(seconds).padStart(2, '0')} s` : `${minutes} min`
  return `${seconds} s`
}

/** `?saved=<seconds>` from the redirect after saving; anything else is ignored. */
export function parseSavedSeconds(value: string | string[] | undefined): number | null {
  if (typeof value !== 'string' || !/^\d{1,5}$/.test(value)) return null
  const seconds = Number(value)
  return seconds >= 1 && seconds <= 86_400 ? seconds : null
}
