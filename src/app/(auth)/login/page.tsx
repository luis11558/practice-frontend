import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { getTranslations } from 'next-intl/server'
import { GoogleButton } from '@/features/auth/components/google-button'
import { LoginForm } from '@/features/auth/components/login-form'
import { PageAlert } from '@/features/auth/components/form-alert'
import { parseErrorParam } from '@/lib/auth/errors'
import { nextFromSearchParams, withNext } from '@/lib/auth/post-auth'
import { createClient } from '@/lib/supabase/server'

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('auth.login')
  return { title: t('title') }
}

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[]>>
}) {
  const params = await searchParams
  const next = nextFromSearchParams(params.next)
  const pageError = parseErrorParam(params.error)

  const supabase = await createClient()
  const { data } = await supabase.auth.getClaims()
  if (data?.claims) redirect(next)

  const t = await getTranslations('auth.login')

  return (
    <>
      <div>
        <h1 className="text-2xl font-semibold">{t('title')}</h1>
        <p className="mt-1.5 text-text-muted">{t('subtitle')}</p>
      </div>
      {pageError ? <PageAlert error={pageError} /> : null}
      <GoogleButton next={next} mode="login" />
      <LoginForm next={next} />
      <p className="text-center text-sm text-text-muted">
        {t('noAccount')}{' '}
        <Link
          href={withNext('/register', next)}
          className="inline-flex min-h-11 items-center font-semibold text-capri-dark underline-offset-4 hover:underline"
        >
          {t('toRegister')}
        </Link>
      </p>
    </>
  )
}
