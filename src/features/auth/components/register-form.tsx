'use client'

import { Mail } from 'lucide-react'
import Link from 'next/link'
import { useTranslations } from 'next-intl'
import { useActionState, useId, useState } from 'react'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { IDLE, type AuthFormState } from '@/lib/auth/state'
import { register } from '../actions'
import { ClientAlert } from './client-alert'
import { Field } from './field'
import { PasswordChecklist } from './password-checklist'
import { PasswordInput } from './password-input'
import { SubmitButton } from './submit-button'

export function RegisterForm({ next }: { next: string }) {
  const t = useTranslations('auth')
  const [state, action] = useActionState<AuthFormState, FormData>(register, IDLE)
  const [password, setPassword] = useState('')
  const checklistId = useId()

  if (state.status === 'sent') {
    return (
      <div role="status" className="flex flex-col gap-4">
        <h2 className="text-xl font-semibold">{t('register.sentTitle')}</h2>
        <p>{t('register.sentBody', { email: state.email })}</p>
        <p className="text-sm text-text-muted">{t('register.sentHint')}</p>
        <Link
          href="/login"
          className="inline-flex min-h-11 items-center font-semibold text-capri-dark underline-offset-4 hover:underline"
        >
          {t('register.back')}
        </Link>
      </div>
    )
  }

  const error = state.status === 'error' ? state : undefined

  return (
    <form action={action} noValidate className="flex flex-col gap-4">
      <input type="hidden" name="next" value={next} />
      {error?.error ? <ClientAlert error={error.error} /> : null}

      <Field label={t('fields.name')} error={error?.fields?.name}>
        {(a11y) => (
          <Input
            {...a11y}
            name="name"
            autoComplete="name"
            required
            maxLength={120}
            defaultValue={error?.values?.name}
          />
        )}
      </Field>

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

      <Field
        label={t('fields.password')}
        error={error?.fields?.password}
        describedBy={checklistId}
        hint={<PasswordChecklist id={checklistId} password={password} />}
      >
        {(a11y) => (
          <PasswordInput {...a11y} name="password" autoComplete="new-password" required onValueChange={setPassword} />
        )}
      </Field>

      <div className="flex flex-col gap-1.5">
        <label className="flex min-h-11 cursor-pointer items-start gap-2.5 text-sm">
          <Checkbox name="terms" required aria-invalid={Boolean(error?.fields?.terms)} className="mt-0.5" />
          <span>
            {t.rich('register.terms', {
              b: (chunks) => <strong className="font-semibold text-capri-dark">{chunks}</strong>,
            })}
          </span>
        </label>
        {error?.fields?.terms ? <p className="text-sm text-danger">{t('fieldErrors.termsRequired')}</p> : null}
      </div>

      <SubmitButton label={t('register.submit')} pendingLabel={t('register.submitting')} />
      <p className="text-center text-xs text-text-muted">{t('register.hint')}</p>
    </form>
  )
}
