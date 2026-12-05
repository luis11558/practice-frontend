'use client'

import { useId, type ReactNode } from 'react'
import { useTranslations } from 'next-intl'
import { Label } from '@/components/ui/label'
import type { FieldErrorKey } from '@/lib/auth/validation'

type FieldProps = {
  label: string
  error?: FieldErrorKey | undefined
  /** Extra element ids (e.g. the password checklist) that describe the control. */
  describedBy?: string | undefined
  children: (props: { id: string; 'aria-invalid': boolean; 'aria-describedby': string | undefined }) => ReactNode
  hint?: ReactNode
}

/** Label + control + localized field error, wired with aria-invalid / aria-describedby. */
export function Field({ label, error, describedBy, hint, children }: FieldProps) {
  const t = useTranslations('auth.fieldErrors')
  const id = useId()
  const errorId = `${id}-error`
  const describedIds = [error ? errorId : undefined, describedBy].filter(Boolean).join(' ') || undefined

  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      {children({ id, 'aria-invalid': Boolean(error), 'aria-describedby': describedIds })}
      {hint}
      {error ? (
        <p id={errorId} className="text-sm text-danger">
          {t(error)}
        </p>
      ) : null}
    </div>
  )
}
