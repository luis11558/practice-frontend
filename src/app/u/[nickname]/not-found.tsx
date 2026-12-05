import { UserX } from 'lucide-react'
import Link from 'next/link'
import { getTranslations } from 'next-intl/server'
import { buttonVariants } from '@/components/ui/button'

/** Same screen for "does not exist", "private" and "not visible to you": it must not reveal which one it is. */
export default async function PublicProfileNotFound() {
  const t = await getTranslations('publicProfile.unavailable')
  return (
    <section className="rounded-card border border-border bg-surface p-6 shadow-card sm:p-10">
      <div className="flex max-w-xl flex-col items-start gap-4">
        <span aria-hidden="true" className="grid size-12 place-items-center rounded-full bg-capri-50 text-capri-dark">
          <UserX className="size-6" />
        </span>
        <h1 className="text-2xl font-semibold text-balance">{t('title')}</h1>
        <p className="text-base text-pretty text-text-muted">{t('description')}</p>
        <Link href="/" className={buttonVariants({ variant: 'outline' })}>
          {t('home')}
        </Link>
      </div>
    </section>
  )
}
