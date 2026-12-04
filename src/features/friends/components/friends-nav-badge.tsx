'use client'

import { useTranslations } from 'next-intl'
import { useRequests } from '../hooks'

/**
 * Pending received requests, over the Friends nav item. It shares the query of the Friends screen (one request, kept
 * fresh for 30 s), shows nothing for zero or while loading/failing, and reads as text for assistive technology.
 */
export function FriendsNavBadge() {
  const t = useTranslations('nav')
  const { data } = useRequests('incoming', { staleTime: 30_000 })
  const count = data?.length ?? 0
  if (count === 0) return null
  return (
    <span className="grid h-5 min-w-5 place-items-center rounded-full bg-primary px-1.5 text-[11px] leading-none font-semibold text-primary-foreground">
      <span aria-hidden="true">{count > 99 ? '99+' : count}</span>
      <span className="sr-only">{t('pendingRequests', { count })}</span>
    </span>
  )
}
