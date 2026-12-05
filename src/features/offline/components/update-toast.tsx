'use client'

import { useTranslations } from 'next-intl'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { useActiveSession } from '@/features/practice/hooks'
import { useOffline } from '../context'

/**
 * "New version available". The update only happens when the user taps the button, never while a practice is in
 * progress (reloading mid-practice would be the worst moment), and never automatically.
 */
export function UpdateToast() {
  const offline = useOffline()
  const t = useTranslations('offline.update')
  const { session } = useActiveSession()
  const [dismissed, setDismissed] = useState(false)
  if (!offline?.update.ready || dismissed) return null
  const practicing = Boolean(session)

  return (
    <div
      role="status"
      className="fixed bottom-[calc(5.5rem+env(safe-area-inset-bottom))] left-4 z-50 flex max-w-sm flex-col gap-3 rounded-card border border-border bg-surface p-4 shadow-card sm:bottom-6"
    >
      <div>
        <p className="font-semibold">{t('title')}</p>
        <p className="text-sm text-text-muted">{practicing ? t('finishFirst') : t('body')}</p>
      </div>
      <div className="flex gap-2">
        <Button className="min-h-11" disabled={practicing} onClick={offline.update.apply}>
          {t('apply')}
        </Button>
        <Button variant="ghost" className="min-h-11" onClick={() => setDismissed(true)}>
          {t('later')}
        </Button>
      </div>
    </div>
  )
}
