'use client'

import { Download, Share, X } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { Button } from '@/components/ui/button'
import { useOffline } from '../context'

/** Small, dismissible, in Profile only: it never interrupts a flow. Chromium gets a button, iOS gets the manual steps. */
export function InstallCard() {
  const offline = useOffline()
  const t = useTranslations('offline.install')
  const view = offline?.install.view
  if (!offline || !view || view === 'hidden') return null

  return (
    <section
      aria-labelledby="install-heading"
      className="flex items-start gap-3 rounded-card border border-border bg-surface p-4 shadow-card"
    >
      <span
        aria-hidden="true"
        className="mt-0.5 grid size-9 shrink-0 place-items-center rounded-full bg-capri-50 text-capri-dark"
      >
        <Download className="size-4" />
      </span>
      <div className="min-w-0 flex-1">
        <h2 id="install-heading" className="text-base font-semibold">
          {t('title')}
        </h2>
        <p className="mt-1 text-sm text-text-muted">{view === 'ios' ? t('iosBody') : t('body')}</p>
        {view === 'ios' ? (
          <ol className="mt-2 flex list-decimal flex-col gap-1 pl-5 text-sm">
            <li>
              {t('iosStepShare')} <Share aria-hidden="true" className="inline size-4 align-text-bottom" />
            </li>
            <li>{t('iosStepAdd')}</li>
          </ol>
        ) : (
          <Button className="mt-3 min-h-11" onClick={() => void offline.install.prompt()}>
            {t('action')}
          </Button>
        )}
      </div>
      <Button
        variant="ghost"
        size="icon"
        className="size-11 shrink-0"
        aria-label={t('dismiss')}
        onClick={offline.install.dismiss}
      >
        <X aria-hidden="true" />
      </Button>
    </section>
  )
}
