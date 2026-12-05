import { AlertCircle } from 'lucide-react'
import { getTranslations } from 'next-intl/server'
import type { AuthErrorKey } from '@/lib/auth/errors'

/** Server-rendered error banner (from `?error=`). Status is conveyed by icon + text, not color alone. */
export async function PageAlert({ error }: { error: AuthErrorKey }) {
  const t = await getTranslations('auth.errors')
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
