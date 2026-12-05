'use client'

import { useLocale, useTranslations } from 'next-intl'
import { useEffect, useId, useMemo, useState } from 'react'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { nicknameIssue, normalizeNickname, type OnboardingData } from '@/lib/onboarding/rules'
import { createClient } from '@/lib/supabase/client'

const COUNTRIES = [
  'AR',
  'BO',
  'BR',
  'CA',
  'CL',
  'CO',
  'CR',
  'CU',
  'DE',
  'DO',
  'EC',
  'ES',
  'FR',
  'GB',
  'GT',
  'HN',
  'IT',
  'MX',
  'NI',
  'PA',
  'PE',
  'PR',
  'PT',
  'PY',
  'SV',
  'US',
  'UY',
  'VE',
]

const selectClass =
  'h-11 w-full rounded-[10px] border border-border bg-surface px-3 text-base text-foreground outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/60 md:text-sm'

type Props = {
  data: OnboardingData
  update: (patch: Partial<OnboardingData>) => void
  taken: boolean
  onTaken: (taken: boolean) => void
}

type Checked = { nickname: string; status: 'available' | 'taken' | 'unknown' }

export function ProfileStep({ data, update, taken, onTaken }: Props) {
  const t = useTranslations('onboarding.profile')
  const locale = useLocale()
  const id = useId()
  const [checked, setChecked] = useState<Checked | null>(null)
  const [touched, setTouched] = useState(data.nickname !== '')

  const issue = nicknameIssue(data.nickname)
  const nickname = normalizeNickname(data.nickname)
  // Derived, so no setState runs synchronously inside the effect.
  const availability: 'idle' | 'checking' | 'available' | 'unknown' =
    issue !== null
      ? 'idle'
      : checked?.nickname !== nickname
        ? 'checking'
        : checked.status === 'taken'
          ? 'idle'
          : checked.status

  // Debounced availability check; the DB stays the source of truth (complete_onboarding rejects a clash).
  useEffect(() => {
    if (issue !== null) return
    let cancelled = false
    const timer = setTimeout(() => {
      void createClient()
        .rpc('is_nickname_available', { p_nickname: nickname })
        .then(({ data: result, error }) => {
          if (cancelled) return
          if (error) {
            setChecked({ nickname, status: 'unknown' })
            return
          }
          onTaken(result === false)
          setChecked({ nickname, status: result === false ? 'taken' : 'available' })
        })
    }, 400)
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [nickname, issue, onTaken])

  const countries = useMemo(() => {
    const names = new Intl.DisplayNames([locale], { type: 'region' })
    return COUNTRIES.map((code) => ({ code, name: names.of(code) ?? code })).sort((a, b) =>
      a.name.localeCompare(b.name, locale),
    )
  }, [locale])

  const timezones = useMemo(() => {
    const all = typeof Intl.supportedValuesOf === 'function' ? Intl.supportedValuesOf('timeZone') : []
    return all.includes(data.timezone) || !data.timezone ? all : [data.timezone, ...all]
  }, [data.timezone])

  const showIssue = touched && issue !== null
  const message = showIssue
    ? t(`errors.${issue}`)
    : taken
      ? t('nicknameTaken')
      : availability === 'checking'
        ? t('nicknameChecking')
        : availability === 'available'
          ? t('nicknameAvailable')
          : null
  const messageIsError = showIssue || taken

  return (
    <div className="flex max-w-sm flex-col gap-5">
      <p className="text-text-muted">{t('description')}</p>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${id}-nickname`}>{t('nickname')}</Label>
        <Input
          id={`${id}-nickname`}
          name="nickname"
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          maxLength={20}
          required
          value={data.nickname}
          aria-invalid={messageIsError}
          aria-describedby={`${id}-nickname-help`}
          onChange={(event) => update({ nickname: event.target.value })}
          onBlur={() => setTouched(true)}
        />
        <p
          id={`${id}-nickname-help`}
          aria-live="polite"
          className={messageIsError ? 'text-sm text-danger' : 'text-sm text-text-muted'}
        >
          {message ?? t('nicknameHint')}
        </p>
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${id}-name`}>{t('displayName')}</Label>
        <Input
          id={`${id}-name`}
          name="displayName"
          autoComplete="name"
          maxLength={80}
          required
          value={data.displayName}
          onChange={(event) => update({ displayName: event.target.value })}
        />
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${id}-country`}>{t('country')}</Label>
        <select
          id={`${id}-country`}
          className={selectClass}
          value={data.countryCode}
          onChange={(event) => update({ countryCode: event.target.value })}
        >
          <option value="">{t('countryNone')}</option>
          {countries.map((country) => (
            <option key={country.code} value={country.code}>
              {country.name}
            </option>
          ))}
        </select>
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${id}-tz`}>{t('timezone')}</Label>
        <select
          id={`${id}-tz`}
          className={selectClass}
          value={data.timezone}
          onChange={(event) => update({ timezone: event.target.value })}
        >
          {timezones.map((zone) => (
            <option key={zone} value={zone}>
              {zone}
            </option>
          ))}
        </select>
      </div>
    </div>
  )
}
