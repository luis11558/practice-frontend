'use client'

import { CloudOff } from 'lucide-react'
import { useFormatter, useTranslations } from 'next-intl'
import { useOnlineStatus } from '../hooks'

/**
 * "Data from <date>": shown whenever what is on screen is the last saved copy and not a fresh answer (no connection,
 * or a refresh that is waiting/failing). Never shown for fresh data.
 */
export function DataFreshness({
  updatedAt,
  stale,
}: {
  /** `dataUpdatedAt` of the query (ms since epoch); 0 when there is no data. */
  updatedAt: number
  /** The query is paused (offline) or its last refresh failed while it still holds data. */
  stale: boolean
}) {
  const t = useTranslations('offline.freshness')
  const format = useFormatter()
  const online = useOnlineStatus()
  if (updatedAt <= 0 || (online && !stale)) return null
  return (
    <p role="note" className="flex items-center gap-2 rounded-lg bg-surface-2 px-3 py-2 text-sm text-text-muted">
      <CloudOff aria-hidden="true" className="size-4 shrink-0" />
      {t('dataFrom', { date: format.dateTime(new Date(updatedAt), { dateStyle: 'medium', timeStyle: 'short' }) })}
    </p>
  )
}

/** Honest empty state for a screen that has nothing saved and cannot load without a connection. */
export function OfflineUnavailable({ title, body }: { title?: string; body?: string }) {
  const t = useTranslations('offline.unavailable')
  return (
    <section role="status" className="rounded-card border border-border bg-surface p-6 shadow-card sm:p-8">
      <div className="flex max-w-xl flex-col items-start gap-3">
        <CloudOff aria-hidden="true" className="size-6 text-warning" />
        <h2 className="text-lg font-semibold">{title ?? t('title')}</h2>
        <p className="text-sm text-text-muted">{body ?? t('body')}</p>
      </div>
    </section>
  )
}
