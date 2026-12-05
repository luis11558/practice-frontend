import type { Metadata } from 'next'
import { getTranslations } from 'next-intl/server'
import { HomeScreen } from '@/features/home/components/home-screen'
import { SessionSavedNotice } from '@/features/practice/components/session-saved-notice'
import { parseSavedSeconds } from '@/lib/practice/format'

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('pages.home')
  return { title: t('title'), description: t('description') }
}

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ saved?: string | string[]; pending?: string | string[] }>
}) {
  const params = await searchParams
  const saved = parseSavedSeconds(params.saved)

  return (
    <>
      {saved !== null ? <SessionSavedNotice seconds={saved} pending={params.pending === '1'} /> : null}
      <HomeScreen />
    </>
  )
}
