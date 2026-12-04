import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { getTranslations } from 'next-intl/server'
import { GoogleButton } from '@/features/auth/components/google-button'
import { RegisterForm } from '@/features/auth/components/register-form'
import { nextFromSearchParams, withNext } from '@/lib/auth/post-auth'
import { createClient } from '@/lib/supabase/server'

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('auth.register')
  return { title: t('title') }
}

export default async function RegisterPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[]>>
}) {
  const next = nextFromSearchParams((await searchParams).next)

  const supabase = await createClient()
  const { data } = await supabase.auth.getClaims()
  if (data?.claims) redirect(next)

  const t = await getTranslations('auth.register')

  return (
    <>
      <div>
        <h1 className="text-2xl font-semibold">{t('title')}</h1>
        <p className="mt-1.5 text-text-muted">{t('subtitle')}</p>
      </div>
      <GoogleButton next={next} mode="register" />
      <RegisterForm next={next} />
      <p className="text-center text-sm text-text-muted">
        {t('haveAccount')}{' '}
        <Link
          href={withNext('/login', next)}
          className="inline-flex min-h-11 items-center font-semibold text-capri-dark underline-offset-4 hover:underline"
        >
          {t('toLogin')}
        </Link>
      </p>
    </>
  )
}
