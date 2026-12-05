'use client'

import { AlertCircle } from 'lucide-react'
import { useTranslations } from 'next-intl'
import type { AuthErrorKey } from '@/lib/auth/errors'

export function ClientAlert({ error }: { error: AuthErrorKey }) {
  const t = useTranslations('auth.errors')
  return (
    <div
      role="alert"
      className="flex items-start gap-2 rounded-[10px] border border-danger/40 bg-danger/10 p-3 text-sm text-foreground"
    >
      <AlertCircle aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-danger" />
      <p>{t(error)}</p>
    </div>
  )
}
