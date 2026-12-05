import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { getTranslations } from 'next-intl/server'
import { PracticeScreen } from '@/features/practice/components/practice-screen'
import { loadPracticeData } from '@/features/practice/data'
import { createClient } from '@/lib/supabase/server'

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('pages.practice')
  return { title: t('title') }
}

export default async function Page() {
  const supabase = await createClient()
  const { data: claims } = await supabase.auth.getClaims()
  const userId = claims?.claims.sub
  if (!userId) redirect('/login')

  const data = await loadPracticeData(supabase, userId)
  return <PracticeScreen {...data} />
}
