import type { Metadata } from 'next'
import Link from 'next/link'
import { getTranslations } from 'next-intl/server'
import { ForgotForm } from '@/features/auth/components/forgot-form'
import { PageAlert } from '@/features/auth/components/form-alert'
import { parseErrorParam } from '@/lib/auth/errors'

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('auth.forgot')
  return { title: t('title') }
}

export default async function ForgotPasswordPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[]>>
}) {
  const pageError = parseErrorParam((await searchParams).error)
  const t = await getTranslations('auth.forgot')

  return (
    <>
      <div>
        <h1 className="text-2xl font-semibold">{t('title')}</h1>
        <p className="mt-1.5 text-text-muted">{t('subtitle')}</p>
      </div>
      {pageError ? <PageAlert error={pageError} /> : null}
      <ForgotForm />
      <Link
        href="/login"
        className="inline-flex min-h-11 items-center justify-center text-sm font-semibold text-capri-dark underline-offset-4 hover:underline"
      >
        {t('back')}
      </Link>
    </>
  )
}
