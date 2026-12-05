import { BookOpen } from 'lucide-react'
import { getTranslations } from 'next-intl/server'
import { EmptyState } from '@/components/layout/empty-state'
import { SessionSavedNotice } from '@/features/practice/components/session-saved-notice'
import { parseSavedSeconds } from '@/lib/practice/format'

export default async function HomePage({ searchParams }: { searchParams: Promise<{ saved?: string | string[] }> }) {
  const saved = parseSavedSeconds((await searchParams).saved)
  const t = await getTranslations('pages.home')
  const common = await getTranslations('common')

  return (
    <>
      {saved !== null ? <SessionSavedNotice seconds={saved} /> : null}
      <EmptyState
        icon={<BookOpen className="size-6" />}
        badge={common('comingSoon')}
        title={t('title')}
        description={t('description')}
        hint={t('hint')}
      />
    </>
  )
}
