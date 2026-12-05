import type { Metadata } from 'next'
import { getTranslations } from 'next-intl/server'
import { FriendsScreen } from '@/features/friends/components/friends-screen'

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('pages.friends')
  return { title: t('title'), description: t('description') }
}

export default function Page() {
  return <FriendsScreen />
}
