'use client'

import { useRouter } from 'next/navigation'
import { useLocale, useTranslations } from 'next-intl'
import { useId, useMemo, useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { COUNTRIES } from '@/lib/onboarding/countries'
import { nicknameIssue } from '@/lib/onboarding/rules'
import { bioIssue, buildProfileUpdate, displayNameIssue, mapProfileError } from '@/lib/profile/rules'
import { createClient } from '@/lib/supabase/client'
import { AvatarField } from './avatar-field'
import { NicknameField } from './nickname-field'
import { StatusMessage, type Status } from './status-message'

const selectClass =
  'h-11 w-full rounded-[10px] border border-border bg-surface px-3 text-base text-foreground outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/60 md:text-sm'

export type ProfileFormInitial = {
  nickname: string
  displayName: string
  bio: string
  countryCode: string
  avatarPath: string | null
  avatarUrl: string | null
}

/** Editable public data: photo, name, nickname (unique), bio and country. Writes `profiles` under RLS. */
export function ProfileForm({ userId, initial }: { userId: string; initial: ProfileFormInitial }) {
  const t = useTranslations('profile.form')
  const tErr = useTranslations('profile.errors')
  const locale = useLocale()
  const router = useRouter()
  const id = useId()
  const [nickname, setNickname] = useState(initial.nickname)
  const [displayName, setDisplayName] = useState(initial.displayName)
  const [bio, setBio] = useState(initial.bio)
  const [countryCode, setCountryCode] = useState(initial.countryCode)
  const [taken, setTaken] = useState(false)
  const [attempted, setAttempted] = useState(false)
  const [saving, setSaving] = useState(false)
  const [status, setStatus] = useState<Status>(null)
  const [saved, setSaved] = useState(initial.nickname)

  const countries = useMemo(() => {
    const names = new Intl.DisplayNames([locale], { type: 'region' })
    // Keep a stored country that is not in the short list selectable, so saving never drops it silently.
    const codes: readonly string[] =
      initial.countryCode && !COUNTRIES.includes(initial.countryCode) ? [initial.countryCode, ...COUNTRIES] : COUNTRIES
    return codes
      .map((code) => ({ code, name: names.of(code) ?? code }))
      .sort((a, b) => a.name.localeCompare(b.name, locale))
  }, [locale, initial.countryCode])

  const nameIssue = displayNameIssue(displayName)
  const bioProblem = bioIssue(bio)
  const bioLength = [...bio.trim()].length
  const update = buildProfileUpdate({ nickname, displayName, bio, countryCode })

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    setAttempted(true)
    setStatus(null)
    if (!update || taken || saving) return
    setSaving(true)
    try {
      const { error } = await createClient().from('profiles').update(update).eq('id', userId)
      if (error) {
        const key = mapProfileError(error)
        if (key === 'nicknameTaken') setTaken(true)
        setStatus({ kind: 'error', text: tErr(key) })
        return
      }
      setSaved(update.nickname)
      setStatus({ kind: 'success', text: t('saved') })
      router.refresh()
    } catch {
      setStatus({ kind: 'error', text: tErr('generic') })
    } finally {
      setSaving(false)
    }
  }

  const initials = (displayName.trim() || nickname || '?').slice(0, 1).toUpperCase()

  return (
    <div className="flex flex-col gap-6">
      <AvatarField userId={userId} initials={initials} avatarPath={initial.avatarPath} avatarUrl={initial.avatarUrl} />
      <form onSubmit={(event) => void onSubmit(event)} noValidate className="flex max-w-lg flex-col gap-5">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${id}-name`}>{t('displayName')}</Label>
          <Input
            id={`${id}-name`}
            name="displayName"
            autoComplete="name"
            maxLength={80}
            required
            value={displayName}
            aria-invalid={attempted && nameIssue !== null}
            aria-describedby={attempted && nameIssue ? `${id}-name-error` : undefined}
            onChange={(event) => setDisplayName(event.target.value)}
          />
          {attempted && nameIssue ? (
            <p id={`${id}-name-error`} className="text-sm text-danger">
              {t(`errors.displayName.${nameIssue}`)}
            </p>
          ) : null}
        </div>

        <NicknameField
          value={nickname}
          current={saved}
          onChange={(value) => {
            setTaken(false)
            setNickname(value)
          }}
          taken={taken}
          onTaken={setTaken}
          showIssue={attempted || nicknameIssue(nickname) === 'format'}
        />

        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${id}-bio`}>{t('bio')}</Label>
          <textarea
            id={`${id}-bio`}
            name="bio"
            rows={4}
            value={bio}
            aria-invalid={bioProblem !== null}
            aria-describedby={`${id}-bio-count`}
            onChange={(event) => setBio(event.target.value)}
            className="w-full rounded-[10px] border border-border bg-surface px-3 py-2 text-base text-foreground outline-none placeholder:text-text-muted focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/60 aria-invalid:border-danger md:text-sm"
          />
          <p id={`${id}-bio-count`} className={bioProblem ? 'text-sm text-danger' : 'text-sm text-text-muted'}>
            {bioProblem ? t('errors.bio.tooLong') : t('bioCount', { count: bioLength })}
          </p>
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${id}-country`}>{t('country')}</Label>
          <select
            id={`${id}-country`}
            className={selectClass}
            value={countryCode}
            onChange={(event) => setCountryCode(event.target.value)}
          >
            <option value="">{t('countryNone')}</option>
            {countries.map((country) => (
              <option key={country.code} value={country.code}>
                {country.name}
              </option>
            ))}
          </select>
        </div>

        <StatusMessage status={status} />
        <div>
          <Button type="submit" disabled={saving} aria-disabled={saving}>
            {saving ? t('saving') : t('save')}
          </Button>
        </div>
      </form>
    </div>
  )
}
