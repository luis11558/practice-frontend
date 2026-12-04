import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { getTranslations } from 'next-intl/server'
import { TunerScreen } from '@/features/tuner/components/tuner-screen'
import { loadTunerData } from '@/features/tuner/data'
import { createClient } from '@/lib/supabase/server'

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('pages.tuner')
  return { title: t('title') }
}

export default async function Page() {
  const supabase = await createClient()
  const { data: claims } = await supabase.auth.getClaims()
  const userId = claims?.claims.sub
  if (!userId) redirect('/login')

  return <TunerScreen {...await loadTunerData(supabase, userId)} />
}
