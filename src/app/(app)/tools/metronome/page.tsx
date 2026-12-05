import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { getTranslations } from 'next-intl/server'
import { OfflineSnapshot } from '@/features/offline/components/offline-snapshot'
import { MetronomeScreen } from '@/features/metronome/components/metronome-screen'
import { loadMetronomeData } from '@/features/metronome/data'
import { createClient } from '@/lib/supabase/server'

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('pages.metronome')
  return { title: t('title') }
}

export default async function Page() {
  const supabase = await createClient()
  const { data: claims } = await supabase.auth.getClaims()
  const userId = claims?.claims.sub
  if (!userId) redirect('/login')

  const data = await loadMetronomeData(supabase, userId)
  return (
    <>
      {data.loadFailed ? null : <OfflineSnapshot name="metronome" data={data} />}
      <MetronomeScreen {...data} />
    </>
  )
}
