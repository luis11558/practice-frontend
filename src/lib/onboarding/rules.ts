/** Pure rules of the onboarding wizard (T4.1c). The DB (`complete_onboarding`, L19) is the source of truth. */

export type Visibility = 'public' | 'friends' | 'private'
export type StepIndex = 0 | 1 | 2

export type OnboardingData = {
  nickname: string
  displayName: string
  /** ISO 3166-1 alpha-2, or '' when the user did not pick one (optional). */
  countryCode: string
  timezone: string
  primary: string | null
  secondary: string[]
  /** `null` until the user chooses: nothing is preselected (L19 decision 5). */
  profileVisibility: Visibility | null
  statsVisibility: Visibility | null
}

/** Same format as `profiles_nickname_format`: 3–20 of [a-z0-9_.], no leading or trailing dot. */
const NICKNAME_PATTERN = /^[a-z0-9_.]{3,20}$/

export type NicknameIssue = 'required' | 'format'

export function normalizeNickname(value: string): string {
  return value.trim().toLowerCase()
}

export function nicknameIssue(value: string): NicknameIssue | null {
  const nickname = normalizeNickname(value)
  if (!nickname) return 'required'
  if (!NICKNAME_PATTERN.test(nickname) || nickname.startsWith('.') || nickname.endsWith('.')) return 'format'
  return null
}

export type InstrumentSelection = { primary: string | null; secondary: string[] }

export function selectPrimary(selection: InstrumentSelection, id: string): InstrumentSelection {
  return { primary: id, secondary: selection.secondary.filter((other) => other !== id) }
}

export function toggleSecondary(selection: InstrumentSelection, id: string): InstrumentSelection {
  if (selection.primary === id) return selection
  const secondary = selection.secondary.includes(id)
    ? selection.secondary.filter((other) => other !== id)
    : [...selection.secondary, id]
  return { primary: selection.primary, secondary }
}

export function canContinue(step: StepIndex, data: OnboardingData): boolean {
  switch (step) {
    case 0:
      return nicknameIssue(data.nickname) === null && data.displayName.trim() !== '' && data.timezone.trim() !== ''
    case 1:
      return data.primary !== null
    case 2:
      return data.profileVisibility !== null && data.statsVisibility !== null
  }
}

export type CompleteOnboardingArgs = {
  p_nickname: string
  p_display_name: string
  p_country_code: string | null
  p_timezone: string
  p_primary_instrument_id: string
  p_secondary_instrument_ids: string[]
  p_profile_visibility: Visibility
  p_stats_visibility: Visibility
}

/** Arguments of the `complete_onboarding` RPC, or `null` when any required choice is still missing. */
export function buildCompleteOnboardingArgs(data: OnboardingData): CompleteOnboardingArgs | null {
  if (!canContinue(0, data) || !canContinue(1, data) || !canContinue(2, data)) return null
  if (data.primary === null || data.profileVisibility === null || data.statsVisibility === null) return null
  return {
    p_nickname: normalizeNickname(data.nickname),
    p_display_name: data.displayName.trim(),
    p_country_code: data.countryCode ? data.countryCode.toUpperCase() : null,
    p_timezone: data.timezone,
    p_primary_instrument_id: data.primary,
    p_secondary_instrument_ids: data.secondary,
    p_profile_visibility: data.profileVisibility,
    p_stats_visibility: data.statsVisibility,
  }
}

export type OnboardingErrorKey = 'nicknameTaken' | 'validation' | 'unauthenticated' | 'generic'

const VALIDATION_CODES = new Set(['22004', '22023', '22001', '22P02', '23503', '23514'])

/** Maps a PostgREST/Postgres error of `complete_onboarding` to a localized message key. */
export function mapRpcError(
  error: { code?: string | undefined; message?: string | undefined } | null | undefined,
): OnboardingErrorKey {
  if (!error) return 'generic'
  if (error.code === '23505') return 'nicknameTaken'
  if (error.code === '28000') return 'unauthenticated'
  if (error.code && VALIDATION_CODES.has(error.code)) return 'validation'
  return 'generic'
}
