import { BookOpen } from 'lucide-react'
import { getTranslations } from 'next-intl/server'
import { EmptyState } from '@/components/layout/empty-state'

export default async function HomePage() {
  const t = await getTranslations('pages.home')
  const common = await getTranslations('common')

  return (
    <EmptyState
      icon={<BookOpen className="size-6" />}
      badge={common('comingSoon')}
      title={t('title')}
      description={t('description')}
      hint={t('hint')}
    />
  )
}
