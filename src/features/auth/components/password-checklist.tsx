'use client'

import { Check, Circle } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { evaluatePassword } from '@/lib/auth/password'
import { cn } from '@/lib/utils'

const RULES = ['minLength', 'letterAndNumber', 'notCommon'] as const

/** Live checklist (client-side feedback only; Supabase enforces `letters_digits` on the server). */
export function PasswordChecklist({ id, password }: { id: string; password: string }) {
  const t = useTranslations('auth.passwordRules')
  const checks = evaluatePassword(password)

  return (
    <ul id={id} aria-label={t('label')} className="mt-1 grid gap-1 text-xs">
      {RULES.map((rule) => {
        const met = checks[rule]
        return (
          <li key={rule} className={cn('flex items-center gap-1.5', met ? 'text-success' : 'text-text-muted')}>
            {met ? <Check aria-hidden="true" className="size-4" /> : <Circle aria-hidden="true" className="size-4" />}
            <span>{t(rule)}</span>
            <span className="sr-only">{met ? t('met') : t('pending')}</span>
          </li>
        )
      })}
    </ul>
  )
}
