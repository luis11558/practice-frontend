import { BarChart3 } from 'lucide-react'
import type { Metadata } from 'next'
import { getTranslations } from 'next-intl/server'
import { EmptyState } from '@/components/layout/empty-state'

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('pages.stats')
  return { title: t('title') }
}

export default async function Page() {
  const t = await getTranslations('pages.stats')
  const common = await getTranslations('common')

  return (
    <EmptyState
      icon={<BarChart3 className="size-6" />}
      badge={common('comingSoon')}
      title={t('title')}
      description={t('description')}
      hint={t('hint')}
    />
  )
}
