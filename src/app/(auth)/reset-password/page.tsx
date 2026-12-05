import type { Metadata } from 'next'
import Link from 'next/link'
import { getTranslations } from 'next-intl/server'
import { ResetForm } from '@/features/auth/components/reset-form'
import { createClient } from '@/lib/supabase/server'

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('auth.reset')
  return { title: t('title') }
}

/** Reached from the recovery link (`/auth/confirm` or `/auth/callback`), which leaves a session behind. */
export default async function ResetPasswordPage() {
  const supabase = await createClient()
  const { data } = await supabase.auth.getClaims()
  const t = await getTranslations('auth.reset')

  if (!data?.claims) {
    return (
      <div role="alert" className="flex flex-col gap-4">
        <h1 className="text-2xl font-semibold">{t('invalidTitle')}</h1>
        <p className="text-text-muted">{t('invalidBody')}</p>
        <Link
          href="/forgot-password"
          className="inline-flex min-h-11 items-center font-semibold text-capri-dark underline-offset-4 hover:underline"
        >
          {t('requestNew')}
        </Link>
      </div>
    )
  }

  return (
    <>
      <div>
        <h1 className="text-2xl font-semibold">{t('title')}</h1>
        <p className="mt-1.5 text-text-muted">{t('subtitle')}</p>
      </div>
      <ResetForm />
    </>
  )
}
