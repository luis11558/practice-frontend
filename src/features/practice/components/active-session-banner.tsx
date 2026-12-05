'use client'

import { Timer } from 'lucide-react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { buttonVariants } from '@/components/ui/button'
import { PRACTICE_HREF } from '@/config/navigation'
import { elapsedSeconds, formatClock } from '@/lib/practice/session'
import { useActiveSession, useNow } from '../hooks'

/** "You have a practice in progress" on every screen but /practice, so a minimized or reloaded practice is never lost. */
export function ActiveSessionBanner() {
  const t = useTranslations('practice.banner')
  const pathname = usePathname()
  const { session } = useActiveSession()
  const now = useNow(session?.status === 'running', 1000)

  if (!session || pathname === PRACTICE_HREF) return null

  return (
    <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-card border border-border bg-accent p-3 text-sm">
      <p className="flex items-center gap-2 font-semibold">
        <Timer aria-hidden="true" className="size-5 shrink-0" />
        <span>{session.status === 'running' ? t('inProgress') : t('paused')}</span>
        <span className="font-mono tabular-nums">{formatClock(elapsedSeconds(session, now))}</span>
      </p>
      <Link href={PRACTICE_HREF} className={buttonVariants({ size: 'default' })}>
        {t('continue')}
      </Link>
    </div>
  )
}
