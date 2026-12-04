export type PracticeInstrument = { id: string; name: string; family: string; isPrimary: boolean }

/** The last used instrument if it is still the user's, else the primary one, else the first. */
export function pickDefaultInstrument(
  instruments: readonly PracticeInstrument[],
  lastUsedId: string | null,
): string | null {
  if (lastUsedId && instruments.some((item) => item.id === lastUsedId)) return lastUsedId
  return (instruments.find((item) => item.isPrimary) ?? instruments[0])?.id ?? null
}

export const COUNTDOWN_PRESETS_MINUTES = [15, 30, 45, 60, 120] as const
export const MIN_TARGET_MINUTES = 1
export const MAX_TARGET_MINUTES = 720

/** Countdown target in seconds from the preset/custom choice; `null` while the custom value is not valid. */
export function targetSecondsFrom(minutes: number): number | null {
  if (!Number.isInteger(minutes) || minutes < MIN_TARGET_MINUTES || minutes > MAX_TARGET_MINUTES) return null
  return minutes * 60
}
