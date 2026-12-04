'use client'

import { BookOpen, TriangleAlert } from 'lucide-react'
import Link from 'next/link'
import { useTranslations } from 'next-intl'
import { Button } from '@/components/ui/button'
import { ApiError } from '@/lib/api/errors'
import { PRACTICE_HREF } from '@/config/navigation'

function Bone({ className }: { className: string }) {
  return <div className={`animate-pulse rounded-card bg-surface-2 motion-reduce:animate-none ${className}`} />
}

/** Layout-matching placeholders; no numbers are invented while loading. */
export function HomeSkeleton() {
  const t = useTranslations('home')
  return (
    <div role="status" aria-busy="true" className="flex flex-col gap-4 lg:grid lg:grid-cols-3">
      <span className="sr-only">{t('loading')}</span>
      <Bone className="h-36 lg:order-2" />
      <Bone className="h-72 lg:order-3" />
      <Bone className="h-60 lg:order-1 lg:col-span-2" />
    </div>
  )
}

export function HomeEmpty() {
  const t = useTranslations('home')
  return (
    <section
      aria-labelledby="home-empty"
      className="rounded-card border border-border bg-surface p-6 shadow-card sm:p-10"
    >
      <div className="flex max-w-xl flex-col items-start gap-4">
        <span aria-hidden="true" className="grid size-12 place-items-center rounded-full bg-capri-50 text-capri-dark">
          <BookOpen className="size-6" />
        </span>
        <h2 id="home-empty" className="text-2xl font-semibold text-balance">
          {t('empty.title')}
        </h2>
        <p className="text-base text-pretty text-text-muted">{t('empty.body')}</p>
        <p className="text-sm text-pretty text-text-muted">{t('empty.hint')}</p>
      </div>
    </section>
  )
}

export function errorKind(error: unknown): 'network' | 'unauthorized' | 'generic' {
  if (error instanceof ApiError) {
    if (error.status === 0) return 'network'
    if (error.status === 401) return 'unauthorized'
  }
  return 'generic'
}

export function HomeError({ error, onRetry, retrying }: { error: unknown; onRetry: () => void; retrying: boolean }) {
  const t = useTranslations('home.error')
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

export function StartPracticeButton({ className }: { className?: string }) {
  const t = useTranslations('home')
  return (
    <Button asChild size="lg" {...(className ? { className } : {})}>
      <Link href={PRACTICE_HREF}>{t('cta')}</Link>
    </Button>
  )
}
