import type { Visibility } from '@/lib/onboarding/rules'

export type CatalogInstrument = { id: string; slug: string; family: string; name: string; sort_order: number }
export type Catalog = { items: CatalogInstrument[] }

export type Me = {
  email: string | null
  profile: {
    nickname: string | null
    display_name: string | null
    country_code: string | null
    timezone: string
    onboarding_completed_at: string | null
  }
  settings: { profile_visibility: Visibility; stats_visibility: Visibility }
}

export const FAMILIES = [
  'bowed_strings',
  'plucked_strings',
  'keyboards',
  'woodwinds',
  'brass',
  'percussion',
  'voice',
  'other',
] as const
export type Family = (typeof FAMILIES)[number]
