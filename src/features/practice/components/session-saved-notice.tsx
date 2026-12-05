'use client'

import { Check, X } from 'lucide-react'
import { usePathname } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { formatShortDuration } from '@/lib/practice/format'

/** Localized confirmation after saving a practice (`/?saved=<seconds>`). The query is dropped so a reload does not repeat it. */
export function SessionSavedNotice({
  seconds,
  pending = false,
  basePath,
}: {
  seconds: number
  /** Saved on this device only: it will be sent when the connection is back. */
  pending?: boolean
  /** Path to restore in the address bar (the offline shell is served under another URL's name). */
  basePath?: string
}) {
  const t = useTranslations('practice.saved')
  const currentPath = usePathname()
  const pathname = basePath ?? currentPath
  const [open, setOpen] = useState(true)

  useEffect(() => {
    window.history.replaceState(window.history.state, '', pathname)
  }, [pathname])

  if (!open) return null
  return (
    <div
      role="status"
      className="mb-6 flex items-start gap-3 rounded-card border border-border bg-surface p-4 shadow-card"
    >
      <Check aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-success" />
      <div className="min-w-0 flex-1">
        <p className="font-semibold">{pending ? t('pendingTitle') : t('title')}</p>
        <p className="text-sm text-text-muted">
          {pending
            ? t('pendingBody', { duration: formatShortDuration(seconds) })
            : t('body', { duration: formatShortDuration(seconds) })}
        </p>
      </div>
      <Button variant="ghost" size="icon" aria-label={t('dismiss')} onClick={() => setOpen(false)}>
        <X aria-hidden="true" />
      </Button>
    </div>
  )
}
