'use client'

import { TriangleAlert, Users } from 'lucide-react'
import Link from 'next/link'
import { useTranslations } from 'next-intl'
import { Button } from '@/components/ui/button'
import { friendErrorKey } from '@/lib/friends/rules'

function Bone({ className }: { className: string }) {
  return <div className={`animate-pulse rounded-card bg-surface-2 motion-reduce:animate-none ${className}`} />
}

/** Layout-matching placeholders while the friends load: no numbers are invented. */
export function FriendsSkeleton() {
  const t = useTranslations('friends')
  return (
    <div role="status" aria-label={t('loading')} aria-busy="true" className="flex flex-col gap-2">
      <span className="sr-only">{t('loading')}</span>
      {[0, 1, 2].map((key) => (
        <Bone key={key} className="h-[4.5rem]" />
      ))}
    </div>
  )
}

export function FriendsEmpty() {
  const t = useTranslations('friends.empty')
  return (
    <section className="rounded-card border border-border bg-surface p-6 shadow-card">
      <div className="flex max-w-xl flex-col items-start gap-3">
        <span aria-hidden="true" className="grid size-12 place-items-center rounded-full bg-capri-50 text-capri-dark">
          <Users className="size-6" />
        </span>
        <h3 className="text-lg font-semibold text-balance">{t('title')}</h3>
        <p className="text-sm text-pretty text-text-muted">{t('body')}</p>
      </div>
    </section>
  )
}

/** Error with a way forward: retry (and sign in again when the session expired). */
export function FriendsError({
  what,
  error,
  onRetry,
  retrying,
}: {
  what: 'friends' | 'requests'
  error: unknown
  onRetry: () => void
  retrying: boolean
}) {
  const t = useTranslations('friends.error')
  const tErrors = useTranslations('friends.errors')
  const key = friendErrorKey(error)
  return (
    <section role="alert" className="rounded-card border border-border bg-surface p-5 shadow-card">
      <div className="flex max-w-xl flex-col items-start gap-3">
        <TriangleAlert aria-hidden="true" className="size-6 text-warning" />
        <h3 className="text-base font-semibold">{t(what === 'friends' ? 'friendsTitle' : 'requestsTitle')}</h3>
        <p className="text-sm text-text-muted">
          {key === 'network' || key === 'unauthorized' ? tErrors(key) : t('generic')}
        </p>
        <div className="flex flex-wrap gap-2">
          <Button onClick={onRetry} disabled={retrying}>
            {t('retry')}
          </Button>
          {key === 'unauthorized' ? (
            <Button asChild variant="outline">
              <Link href="/login">{t('login')}</Link>
            </Button>
          ) : null}
        </div>
      </div>
    </section>
  )
}
