/** Pure rules of the profile screen (T4.2/T4.3). The database stays the source of truth (T4.2 migration 12). */
import { mapRpcError, nicknameIssue, normalizeNickname, type InstrumentSelection } from '@/lib/onboarding/rules'

// ---------------------------------------------------------------- avatar (bucket `avatars`, migration 9)

export const AVATAR_MAX_BYTES = 2 * 1024 * 1024
export const AVATAR_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const
const EXTENSIONS: Record<(typeof AVATAR_TYPES)[number], string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
}

export type AvatarIssue = 'type' | 'size'

export function validateAvatarFile(file: { type: string; size: number }): AvatarIssue | null {
  if (!(AVATAR_TYPES as readonly string[]).includes(file.type)) return 'type'
  if (file.size <= 0 || file.size > AVATAR_MAX_BYTES) return 'size'
  return null
}

/** `<uid>/avatar-<timestamp>.<ext>`: one folder per user (Storage policy) and a fresh name per upload (no stale cache). */
export function buildAvatarPath(userId: string, type: string, now: number): string {
  const ext = EXTENSIONS[type as keyof typeof EXTENSIONS] ?? 'bin'
  return `${userId}/avatar-${now}.${ext}`
}

/** Mirrors `profiles_avatar_path_own_folder` + `profiles_avatar_path_no_traversal`. */
export function avatarPathIssue(userId: string, path: string): 'folder' | null {
  if (path.includes('..')) return 'folder'
  const prefix = `${userId}/`
  if (!path.startsWith(prefix)) return 'folder'
  return /^[A-Za-z0-9._-]{1,100}$/.test(path.slice(prefix.length)) ? null : 'folder'
}

export function avatarPublicUrl(supabaseUrl: string, path: string | null | undefined): string | null {
  if (!path) return null
  return `${supabaseUrl.replace(/\/+$/, '')}/storage/v1/object/public/avatars/${path}`
}

// ---------------------------------------------------------------- identity fields

export function displayNameIssue(value: string): 'required' | 'tooLong' | null {
  const name = value.trim()
  if (!name) return 'required'
  return [...name].length > 80 ? 'tooLong' : null
}

export function bioIssue(value: string): 'tooLong' | null {
  return [...value.trim()].length > 280 ? 'tooLong' : null
}

export type ProfileForm = { nickname: string; displayName: string; bio: string; countryCode: string }
export type ProfileUpdate = {
  nickname: string
  display_name: string
  bio: string | null
  country_code: string | null
}

/** Columns granted for UPDATE on `profiles`, or `null` while any field is invalid. */
export function buildProfileUpdate(form: ProfileForm): ProfileUpdate | null {
  if (nicknameIssue(form.nickname) !== null || displayNameIssue(form.displayName) !== null) return null
  if (bioIssue(form.bio) !== null) return null
  const bio = form.bio.trim()
  return {
    nickname: normalizeNickname(form.nickname),
    display_name: form.displayName.trim(),
    bio: bio || null,
    country_code: form.countryCode ? form.countryCode.toUpperCase() : null,
  }
}

// ---------------------------------------------------------------- preferences

/** `practice_preferences.tuner_a4_hz`: numeric(5,2) between 415 and 466. */
export function parseA4(value: string): number | null {
  const text = value.trim().replace(',', '.')
  if (!/^\d{3}(\.\d{1,2})?$/.test(text)) return null
  const hz = Number(text)
  return hz >= 415 && hz <= 466 ? hz : null
}

export type ProfileErrorKey = 'nicknameTaken' | 'validation' | 'unauthenticated' | 'forbidden' | 'generic'

/** Maps a PostgREST/Postgres error of a profile write to a localized message key. */
export function mapProfileError(
  error: { code?: string | undefined; message?: string | undefined } | null | undefined,
): ProfileErrorKey {
  if (error?.code === 'PGRST301' || error?.code === 'PGRST303') return 'unauthenticated'
  if (error?.code === '42501') return 'forbidden'
  return mapRpcError(error)
}

// ---------------------------------------------------------------- instruments

/** Same primary and same set of secondaries (order is irrelevant). */
export function sameSelection(a: InstrumentSelection, b: InstrumentSelection): boolean {
  if (a.primary !== b.primary || a.secondary.length !== b.secondary.length) return false
  const other = new Set(b.secondary)
  return a.secondary.every((id) => other.has(id))
}

export function buildSetInstrumentsArgs(
  selection: InstrumentSelection,
): { p_primary: string; p_secondary: string[] } | null {
  if (selection.primary === null) return null
  const secondary = [...new Set(selection.secondary)].filter((id) => id !== selection.primary)
  return { p_primary: selection.primary, p_secondary: secondary }
}

const FAMILY_VALUES = [
  'bowed_strings',
  'plucked_strings',
  'keyboards',
  'woodwinds',
  'brass',
  'percussion',
  'voice',
  'other',
]

export type CustomInstrumentForm = { name: string; family: string }
export type CustomInstrumentIssue = 'required' | 'tooLong' | 'family' | 'duplicate'

function fold(value: string): string {
  return value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim()
}

export function customInstrumentIssue(
  form: CustomInstrumentForm,
  knownNames: readonly string[] = [],
): CustomInstrumentIssue | null {
  const name = form.name.trim()
  if (!name) return 'required'
  if ([...name].length > 60) return 'tooLong'
  if (!FAMILY_VALUES.includes(form.family)) return 'family'
  const folded = fold(name)
  return knownNames.some((known) => fold(known) === folded) ? 'duplicate' : null
}

/** Custom rows sort after the catalog inside their family (catalog `sort_order` is below 1000). */
export const CUSTOM_SORT_ORDER = 1000

export function buildCustomInstrument(
  userId: string,
  form: CustomInstrumentForm,
): { owner_id: string; family: string; name: string; sort_order: number } | null {
  if (customInstrumentIssue(form) !== null) return null
  return { owner_id: userId, family: form.family, name: form.name.trim(), sort_order: CUSTOM_SORT_ORDER }
}

// ---------------------------------------------------------------- public profile card

export type PublicInstrument = { name: string; family: string; isPrimary: boolean }
export type PublicCard = {
  nickname: string
  displayName: string | null
  avatarPath: string | null
  bio: string | null
  countryCode: string | null
  createdAt: string
  instruments: PublicInstrument[]
}

/** Route param → nickname to look up, or `null` when it cannot be a nickname (no query is made then). */
export function resolvePublicNickname(raw: string): string | null {
  let decoded: string
  try {
    decoded = decodeURIComponent(raw)
  } catch {
    return null
  }
  return nicknameIssue(decoded) === null ? normalizeNickname(decoded) : null
}

const str = (value: unknown): string | null => (typeof value === 'string' ? value : null)

/**
 * First row of `public_profile_card`, reduced to the public fields; `null` when there is none or it is malformed.
 * Whether the user is private, unknown or unreadable is deliberately indistinguishable here.
 */
export function parsePublicCard(rows: unknown): PublicCard | null {
  if (!Array.isArray(rows)) return null
  const row: unknown = rows[0]
  if (typeof row !== 'object' || row === null) return null
  const r = row as Record<string, unknown>
  const nickname = str(r.nickname)
  const createdAt = str(r.created_at)
  if (!nickname || !createdAt) return null
  const instruments = Array.isArray(r.instruments)
    ? r.instruments.flatMap((item: unknown): PublicInstrument[] => {
        if (typeof item !== 'object' || item === null) return []
        const i = item as Record<string, unknown>
        const name = str(i.name)
        const family = str(i.family)
        return name && family ? [{ name, family, isPrimary: i.is_primary === true }] : []
      })
    : []
  return {
    nickname,
    displayName: str(r.display_name),
    avatarPath: str(r.avatar_path),
    bio: str(r.bio),
    countryCode: str(r.country_code),
    createdAt,
    instruments,
  }
}
