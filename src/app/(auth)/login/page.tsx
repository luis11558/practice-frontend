import type { Metadata } from 'next'
import Link from 'next/link'
import { getTranslations } from 'next-intl/server'

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('auth.login')
  return { title: t('title') }
}

// Placeholder: the real screen is task T4.1.
export default async function Page() {
  const t = await getTranslations('auth.login')

  return (
    <section className="flex flex-col gap-4">
      <h1 className="text-2xl font-semibold">{t('title')}</h1>
      <p className="text-text-muted">{t('placeholder')}</p>
      <Link
        href="/register"
        className="inline-flex min-h-11 items-center text-sm font-medium text-capri-dark underline-offset-4 hover:underline"
      >
        {t('toRegister')}
      </Link>
    </section>
  )
}
