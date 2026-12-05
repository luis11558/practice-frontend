import { Play } from 'lucide-react'
import type { Metadata } from 'next'
import { getTranslations } from 'next-intl/server'
import { EmptyState } from '@/components/layout/empty-state'

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('pages.practice')
  return { title: t('title') }
}

export default async function Page() {
  const t = await getTranslations('pages.practice')
  const common = await getTranslations('common')

  return (
    <EmptyState
      icon={<Play className="size-6" />}
      badge={common('comingSoon')}
      title={t('title')}
      description={t('description')}
      hint={t('hint')}
    />
  )
}
