import type { Metadata } from 'next'
import { getTranslations } from 'next-intl/server'
import { StatsScreen } from '@/features/stats/components/stats-screen'

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('pages.stats')
  return { title: t('title'), description: t('description') }
}

export default function Page() {
  return <StatsScreen />
}
