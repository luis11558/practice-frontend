import { Music2 } from 'lucide-react'
import type { Metadata } from 'next'
import { getTranslations } from 'next-intl/server'
import { EmptyState } from '@/components/layout/empty-state'

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('pages.metronome')
  return { title: t('title') }
}

export default async function Page() {
  const t = await getTranslations('pages.metronome')
  const common = await getTranslations('common')

  return (
    <EmptyState
      icon={<Music2 className="size-6" />}
      badge={common('comingSoon')}
      title={t('title')}
      description={t('description')}
      hint={t('hint')}
    />
  )
}
