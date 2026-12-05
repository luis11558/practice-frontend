'use client'

import { useTranslations } from 'next-intl'
import { useActionState, useId, useState } from 'react'
import { IDLE, type AuthFormState } from '@/lib/auth/state'
import { resetPassword } from '../actions'
import { ClientAlert } from './client-alert'
import { Field } from './field'
import { PasswordChecklist } from './password-checklist'
import { PasswordInput } from './password-input'
import { SubmitButton } from './submit-button'

export function ResetForm() {
  const t = useTranslations('auth')
  const [state, action] = useActionState<AuthFormState, FormData>(resetPassword, IDLE)
  const [password, setPassword] = useState('')
  const checklistId = useId()
  const error = state.status === 'error' ? state : undefined

  return (
    <form action={action} noValidate className="flex flex-col gap-4">
      {error?.error ? <ClientAlert error={error.error} /> : null}
      <Field
        label={t('fields.newPassword')}
        error={error?.fields?.password}
        describedBy={checklistId}
        hint={<PasswordChecklist id={checklistId} password={password} />}
      >
        {(a11y) => (
          <PasswordInput {...a11y} name="password" autoComplete="new-password" required onValueChange={setPassword} />
        )}
      </Field>
      <Field label={t('fields.confirmPassword')} error={error?.fields?.confirm}>
        {(a11y) => <PasswordInput {...a11y} name="confirm" autoComplete="new-password" required />}
      </Field>
      <SubmitButton label={t('reset.submit')} pendingLabel={t('reset.submitting')} />
    </form>
  )
}
