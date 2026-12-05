'use client'

import { useTranslations } from 'next-intl'
import { useEffect, useId, useState } from 'react'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { nicknameIssue, normalizeNickname } from '@/lib/onboarding/rules'
import { createClient } from '@/lib/supabase/client'

type Checked = { nickname: string; status: 'available' | 'taken' | 'unknown' }

/** Nickname input with a debounced availability check (`is_nickname_available`); the DB still has the last word. */
export function NicknameField({
  value,
  current,
  onChange,
  taken,
  onTaken,
  showIssue,
}: {
  value: string
  /** The saved nickname: it is always "available" to its owner, no request needed. */
  current: string
  onChange: (value: string) => void
  taken: boolean
  onTaken: (taken: boolean) => void
  showIssue: boolean
}) {
  const t = useTranslations('profile.nickname')
  const id = useId()
  const [checked, setChecked] = useState<Checked | null>(null)

  const issue = nicknameIssue(value)
  const nickname = normalizeNickname(value)
  const unchanged = nickname === current
  const availability: 'idle' | 'checking' | 'available' | 'unknown' =
    issue !== null || unchanged
      ? 'idle'
      : checked?.nickname !== nickname
        ? 'checking'
        : checked.status === 'taken'
          ? 'idle'
          : checked.status

  useEffect(() => {
    if (issue !== null || unchanged) return
    let cancelled = false
    const timer = setTimeout(() => {
      void createClient()
        .rpc('is_nickname_available', { p_nickname: nickname })
        .then(({ data, error }) => {
          if (cancelled) return
          if (error) {
            setChecked({ nickname, status: 'unknown' })
            return
          }
          onTaken(data === false)
          setChecked({ nickname, status: data === false ? 'taken' : 'available' })
        })
    }, 400)
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [nickname, issue, unchanged, onTaken])

  const issueShown = showIssue && issue !== null
  const message = issueShown
    ? t(`errors.${issue}`)
    : taken
      ? t('taken')
      : availability === 'checking'
        ? t('checking')
        : availability === 'available'
          ? t('available')
          : null
  const isError = issueShown || taken

  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={`${id}-nickname`}>{t('label')}</Label>
      <Input
        id={`${id}-nickname`}
        name="nickname"
        autoComplete="off"
        autoCapitalize="none"
        spellCheck={false}
        maxLength={20}
        required
        value={value}
        aria-invalid={isError}
        aria-describedby={`${id}-nickname-help`}
        onChange={(event) => onChange(event.target.value)}
      />
      <p
        id={`${id}-nickname-help`}
        aria-live="polite"
        className={isError ? 'text-sm text-danger' : 'text-sm text-text-muted'}
      >
        {message ?? t('hint')}
      </p>
    </div>
  )
}
