'use client'

import { Mail } from 'lucide-react'
import Link from 'next/link'
import { useTranslations } from 'next-intl'
import { useActionState } from 'react'
import { Input } from '@/components/ui/input'
import { IDLE, type AuthFormState } from '@/lib/auth/state'
import { requestPasswordReset } from '../actions'
import { ClientAlert } from './client-alert'
import { Field } from './field'
import { SubmitButton } from './submit-button'

export function ForgotForm() {
  const t = useTranslations('auth')
  const [state, action] = useActionState<AuthFormState, FormData>(requestPasswordReset, IDLE)

  if (state.status === 'sent') {
    return (
      <div role="status" className="flex flex-col gap-4">
        <h2 className="text-xl font-semibold">{t('forgot.sentTitle')}</h2>
        <p>{t('forgot.sentBody', { email: state.email })}</p>
        <Link
          href="/login"
          className="inline-flex min-h-11 items-center font-semibold text-capri-dark underline-offset-4 hover:underline"
        >
          {t('forgot.back')}
        </Link>
      </div>
    )
  }

  const error = state.status === 'error' ? state : undefined

  return (
    <form action={action} noValidate className="flex flex-col gap-4">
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
      <SubmitButton label={t('forgot.submit')} pendingLabel={t('forgot.submitting')} />
    </form>
  )
}
