'use client'

import { LogOut } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { useRef, useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/button'
import { useOffline } from '@/features/offline/context'
import { browserWipeDeps } from '@/lib/offline/browser'
import { getDb } from '@/lib/offline/db'
import { wipeAllUserData } from '@/lib/offline/scope'
import { cn } from '@/lib/utils'

/**
 * Sign-out form. Before the server action runs, everything this device keeps about the user is wiped (local
 * database, persisted query cache, active practice, worker caches). Practices that were never synced would be lost
 * with it, so the user is asked first.
 */
export function LogoutForm({
  action,
  label,
  variant = 'outline',
  className,
  responsiveLabel = false,
}: {
  action: () => Promise<void>
  label: string
  variant?: 'outline' | 'ghost'
  className?: string | undefined
  responsiveLabel?: boolean
}) {
  const t = useTranslations('offline.logout')
  const offline = useOffline()
  const form = useRef<HTMLFormElement>(null)
  const wiped = useRef(false)
  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy] = useState(false)
  const unsent = offline ? offline.snapshot.pending + offline.snapshot.attention : 0

  async function wipeThenSubmit() {
    setBusy(true)
    try {
      if (offline) await offline.wipe()
      else await wipeAllUserData(browserWipeDeps(await getDb()))
    } catch {
      // the wipe reports its own failures per step; signing out must still happen
    }
    wiped.current = true
    form.current?.requestSubmit()
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    if (wiped.current) return // second pass: let the server action run
    event.preventDefault()
    if (unsent > 0) setConfirming(true)
    else void wipeThenSubmit()
  }

  return (
    <form ref={form} action={action} onSubmit={onSubmit}>
      {confirming ? (
        <div
          role="alertdialog"
          aria-labelledby="logout-warning"
          className="flex flex-col gap-3 rounded-lg bg-surface-2 p-3 text-sm"
        >
          <p id="logout-warning">{t('unsent', { count: unsent })}</p>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              className="min-h-11"
              disabled={busy}
              onClick={() => setConfirming(false)}
            >
              {t('cancel')}
            </Button>
            {offline?.snapshot.online ? (
              <Button
                type="button"
                variant="outline"
                className="min-h-11"
                disabled={busy}
                onClick={() => void offline.controller.trigger('manual')}
              >
                {t('syncFirst')}
              </Button>
            ) : null}
            <Button
              type="button"
              variant="destructive"
              className="min-h-11"
              disabled={busy}
              onClick={() => void wipeThenSubmit()}
            >
              {t('discardAndLogout')}
            </Button>
          </div>
        </div>
      ) : (
        <Button type="submit" variant={variant} className={cn(className)} disabled={busy}>
          <LogOut aria-hidden="true" />
          <span className={cn(responsiveLabel && 'sr-only lg:not-sr-only')}>{label}</span>
        </Button>
      )}
    </form>
  )
}
