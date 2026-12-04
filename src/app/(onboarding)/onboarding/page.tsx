import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { getTranslations } from 'next-intl/server'
import { OnboardingWizard } from '@/features/onboarding/components/onboarding-wizard'
import type { Catalog, Me } from '@/features/onboarding/types'
import { createServerApiClient } from '@/lib/api/server'

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('onboarding')
  return { title: t('metaTitle') }
}

export default async function Page() {
  const api = await createServerApiClient()
  const [me, catalog] = await Promise.all([api.get<Me>('/v1/me'), api.get<Catalog>('/v1/instruments')])
  // Already done: nothing to onboard (the (app) layout does the reverse redirect).
  if (me.profile.onboarding_completed_at) redirect('/')

  return <OnboardingWizard me={me} catalog={catalog} />
}
