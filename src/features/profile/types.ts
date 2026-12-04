import type { Visibility } from '@/lib/onboarding/rules'

export type ThemeValue = 'system' | 'light' | 'dark'
export type NoteNaming = 'english' | 'latin'

export type ProfileView = {
  nickname: string | null
  displayName: string | null
  bio: string | null
  countryCode: string | null
  avatarPath: string | null
  createdAt: string
}

export type SettingsView = {
  theme: ThemeValue
  profileVisibility: Visibility
  statsVisibility: Visibility
  searchable: boolean
}

export type PreferencesView = { noteNaming: NoteNaming; tunerA4Hz: number }

export type InstrumentRow = { id: string; name: string; family: string; sort_order: number; owner_id: string | null }
