'use client'

import { Mail } from 'lucide-react'
import Link from 'next/link'
import { useTranslations } from 'next-intl'
import { useActionState } from 'react'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { login } from '../actions'
import { IDLE, type AuthFormState } from '@/lib/auth/state'
import { ClientAlert } from './client-alert'
import { Field } from './field'
import { PasswordInput } from './password-input'
import { SubmitButton } from './submit-button'

export function LoginForm({ next }: { next: string }) {
  const t = useTranslations('auth')
  const [state, action] = useActionState<AuthFormState, FormData>(login, IDLE)
  const error = state.status === 'error' ? state : undefined

  return (
    <form action={action} noValidate className="flex flex-col gap-4">
      <input type="hidden" name="next" value={next} />
      {error?.error ? <ClientAlert error={error.error} /> : null}

      <Field label={t('fields.email')} error={error?.fields?.email}>
        {(a11y) => (
          <div className="relative flex items-center">
            <Mail aria-hidden="true" className="pointer-events-none absolute left-3 size-5 text-text-muted" />
            <Input
              {...a11y}
              name="email"
              type="email"
              inputMode="email"
              autoComplete="email"
              autoCapitalize="none"
              spellCheck={false}
              required
              defaultValue={error?.values?.email}
              className="pl-10"
            />
          </div>
        )}
      </Field>

      <Field label={t('fields.password')} error={error?.fields?.password}>
        {(a11y) => <PasswordInput {...a11y} name="password" autoComplete="current-password" required />}
      </Field>

      <div className="flex flex-wrap items-center justify-between gap-x-4 text-sm">
        <label className="flex min-h-11 cursor-pointer items-center gap-2.5">
          <Checkbox name="remember" defaultChecked />
          {t('login.remember')}
        </label>
        <Link
          href="/forgot-password"
          className="inline-flex min-h-11 items-center font-semibold text-capri-dark underline-offset-4 hover:underline"
        >
          {t('login.forgot')}
        </Link>
      </div>

      <SubmitButton label={t('login.submit')} pendingLabel={t('login.submitting')} />
    </form>
  )
}
