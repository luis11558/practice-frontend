'use client'

import { BarChart3, TriangleAlert } from 'lucide-react'
import Link from 'next/link'
import { useTranslations } from 'next-intl'
import { Button } from '@/components/ui/button'
import { PRACTICE_HREF } from '@/config/navigation'
import { ApiError } from '@/lib/api/errors'

function Bone({ className }: { className: string }) {
  return <div className={`animate-pulse rounded-card bg-surface-2 motion-reduce:animate-none ${className}`} />
}

/** Layout-matching placeholders; no numbers are invented while loading. */
export function StatsSkeleton() {
  const t = useTranslations('stats')
  return (
    <div role="status" aria-busy="true" className="flex flex-col gap-4">
      <span className="sr-only">{t('loading')}</span>
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5">
        {[0, 1, 2, 3, 4].map((key) => (
          <Bone key={key} className="h-24" />
        ))}
      </div>
      <Bone className="h-44" />
      <div className="grid gap-4 lg:grid-cols-2">
        <Bone className="h-72" />
        <Bone className="h-72" />
      </div>
    </div>
  )
}

/** Never practiced: honest, no fake numbers, one way forward. */
export function StatsEmpty() {
  const t = useTranslations('stats.empty')
  return (
    <section
      aria-labelledby="stats-empty"
      className="rounded-card border border-border bg-surface p-6 shadow-card sm:p-10"
    >
      <div className="flex max-w-xl flex-col items-start gap-4">
        <span aria-hidden="true" className="grid size-12 place-items-center rounded-full bg-capri-50 text-capri-dark">
          <BarChart3 className="size-6" />
        </span>
        <h2 id="stats-empty" className="text-2xl font-semibold text-balance">
          {t('title')}
        </h2>
        <p className="text-base text-pretty text-text-muted">{t('body')}</p>
        <Button asChild size="lg">
          <Link href={PRACTICE_HREF}>{t('cta')}</Link>
        </Button>
      </div>
    </section>
  )
}

export function errorKind(error: unknown): 'network' | 'unauthorized' | 'range' | 'generic' {
  if (error instanceof ApiError) {
    if (error.status === 0) return 'network'
    if (error.status === 401) return 'unauthorized'
    if (error.code === 'STATS_RANGE_INVALID') return 'range'
  }
  return 'generic'
}

export function StatsError({
  error,
  onRetry,
  retrying,
  onReset,
}: {
  error: unknown
  onRetry: () => void
  retrying: boolean
  onReset?: () => void
}) {
  const t = useTranslations('stats.error')
  const kind = errorKind(error)
  return (
    <section role="alert" className="rounded-card border border-border bg-surface p-6 shadow-card sm:p-8">
      <div className="flex max-w-xl flex-col items-start gap-3">
        <TriangleAlert aria-hidden="true" className="size-6 text-warning" />
        <h2 className="text-lg font-semibold">{t('title')}</h2>
        <p className="text-sm text-text-muted">{t(kind)}</p>
        <div className="flex flex-wrap gap-2">
          <Button onClick={onRetry} disabled={retrying}>
            {t('retry')}
          </Button>
          {onReset ? (
            <Button variant="outline" onClick={onReset}>
              {t('reset')}
            </Button>
          ) : null}
          {kind === 'unauthorized' ? (
            <Button asChild variant="outline">
              <Link href="/login">{t('login')}</Link>
            </Button>
          ) : null}
        </div>
      </div>
    </section>
  )
}
