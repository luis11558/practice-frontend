'use client'

import { useTranslations } from 'next-intl'
import { useId, useState, type FormEvent } from 'react'
import { LocaleSwitcher } from '@/components/layout/locale-switcher'
import { ThemeToggle } from '@/components/layout/theme-toggle'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { RadioGroup } from '@/features/onboarding/components/privacy-step'
import type { Locale } from '@/i18n/resolve-locale'
import type { Visibility } from '@/lib/onboarding/rules'
import { mapProfileError, parseA4 } from '@/lib/profile/rules'
import { createClient } from '@/lib/supabase/client'
import { cn } from '@/lib/utils'
import type { NoteNaming, PreferencesView, SettingsView } from '../types'
import { StatusMessage, type Status } from './status-message'

const NAMINGS: NoteNaming[] = ['english', 'latin']

/**
 * Preferences and privacy. Every control saves as soon as it changes (no Save button) to `user_settings`
 * or `practice_preferences` under RLS, and reports the result in one live region.
 */
export function PreferencesForm({
  userId,
  settings,
  preferences,
}: {
  userId: string
  settings: SettingsView
  preferences: PreferencesView
}) {
  const t = useTranslations('profile.preferences')
  const tErr = useTranslations('profile.errors')
  const id = useId()
  const [profileVisibility, setProfileVisibility] = useState<Visibility>(settings.profileVisibility)
  const [statsVisibility, setStatsVisibility] = useState<Visibility>(settings.statsVisibility)
  const [searchable, setSearchable] = useState(settings.searchable)
  const [noteNaming, setNoteNaming] = useState<NoteNaming>(preferences.noteNaming)
  const [a4, setA4] = useState(String(preferences.tunerA4Hz))
  const [a4Saved, setA4Saved] = useState(preferences.tunerA4Hz)
  const [a4Invalid, setA4Invalid] = useState(false)
  const [status, setStatus] = useState<Status>(null)

  async function save(
    table: 'user_settings' | 'practice_preferences',
    patch: Record<string, string | number | boolean>,
  ): Promise<boolean> {
    try {
      const { error } = await createClient().from(table).update(patch).eq('user_id', userId)
      if (error) {
        setStatus({ kind: 'error', text: tErr(mapProfileError(error)) })
        return false
      }
      setStatus({ kind: 'success', text: t('saved') })
      return true
    } catch {
      setStatus({ kind: 'error', text: tErr('generic') })
      return false
    }
  }

  async function changeVisibility(
    column: 'profile_visibility' | 'stats_visibility',
    value: Visibility,
    previous: Visibility,
    set: (value: Visibility) => void,
  ) {
    set(value)
    if (!(await save('user_settings', { [column]: value }))) set(previous)
  }

  async function changeSearchable(value: boolean) {
    setSearchable(value)
    if (!(await save('user_settings', { searchable: value }))) setSearchable(!value)
  }

  async function changeNaming(value: NoteNaming) {
    if (value === noteNaming) return
    const previous = noteNaming
    setNoteNaming(value)
    if (!(await save('practice_preferences', { note_naming: value }))) setNoteNaming(previous)
  }

  async function commitA4(event?: FormEvent) {
    event?.preventDefault()
    const hz = parseA4(a4)
    if (hz === null) {
      setA4Invalid(true)
      setStatus(null)
      return
    }
    setA4Invalid(false)
    if (hz === a4Saved) return
    if (await save('practice_preferences', { tuner_a4_hz: hz })) {
      setA4Saved(hz)
      setA4(String(hz))
    }
  }

  const pill = (active: boolean) =>
    cn(
      'min-h-11 rounded-lg px-3 text-sm font-medium text-text-muted transition-colors duration-150 hover:text-foreground motion-reduce:transition-none',
      active && 'bg-surface text-foreground shadow-card',
    )

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col gap-5 sm:flex-row sm:gap-10">
        <div className="flex flex-col gap-2">
          <span className="text-sm text-text-muted">{t('language')}</span>
          <LocaleSwitcher
            onChange={async (locale: Locale) => {
              await save('user_settings', { locale })
            }}
          />
        </div>
        <div className="flex flex-col gap-2">
          <span className="text-sm text-text-muted">{t('theme')}</span>
          <ThemeToggle onChange={(theme) => void save('user_settings', { theme })} />
        </div>
      </div>

      <div className="flex flex-col gap-5 sm:flex-row sm:gap-10">
        <div className="flex flex-col gap-2">
          <span id={`${id}-naming`} className="text-sm text-text-muted">
            {t('noteNaming')}
          </span>
          <div
            role="group"
            aria-labelledby={`${id}-naming`}
            className="inline-flex gap-1 rounded-[10px] bg-surface-2 p-1"
          >
            {NAMINGS.map((value) => (
              <button
                key={value}
                type="button"
                aria-pressed={noteNaming === value}
                className={pill(noteNaming === value)}
                onClick={() => void changeNaming(value)}
              >
                {t(`naming.${value}`)}
              </button>
            ))}
          </div>
        </div>
        <form onSubmit={(event) => void commitA4(event)} noValidate className="flex flex-col gap-1.5">
          <Label htmlFor={`${id}-a4`}>{t('a4')}</Label>
          <div className="flex items-center gap-2">
            <Input
              id={`${id}-a4`}
              name="a4"
              inputMode="decimal"
              className="w-28"
              value={a4}
              aria-invalid={a4Invalid}
              aria-describedby={`${id}-a4-help`}
              onChange={(event) => {
                setA4(event.target.value)
                setA4Invalid(false)
              }}
              onBlur={() => void commitA4()}
            />
            <span className="text-sm text-text-muted">Hz</span>
          </div>
          <p id={`${id}-a4-help`} className={a4Invalid ? 'text-sm text-danger' : 'text-sm text-text-muted'}>
            {a4Invalid ? t('a4Invalid') : t('a4Hint')}
          </p>
        </form>
      </div>

      <div className="flex max-w-sm flex-col gap-6">
        <RadioGroup
          legend={t('profileVisibility')}
          name="profileVisibility"
          value={profileVisibility}
          labelKey="profile"
          onChange={(value) =>
            void changeVisibility('profile_visibility', value, profileVisibility, setProfileVisibility)
          }
        />
        <RadioGroup
          legend={t('statsVisibility')}
          name="statsVisibility"
          value={statsVisibility}
          labelKey="stats"
          onChange={(value) => void changeVisibility('stats_visibility', value, statsVisibility, setStatsVisibility)}
        />
        <label className="flex min-h-11 cursor-pointer items-center gap-3">
          <input
            type="checkbox"
            checked={searchable}
            onChange={(event) => void changeSearchable(event.target.checked)}
            className="size-5 accent-[var(--capri-dark,#0a7faa)]"
          />
          <span className="text-sm">{t('searchable')}</span>
        </label>
        <p className="text-sm text-text-muted">{t('privacyNote')}</p>
      </div>

      <StatusMessage status={status} />
    </div>
  )
}
