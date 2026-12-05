'use client'

import { useLocale, useTranslations } from 'next-intl'
import { useRouter } from 'next/navigation'
import { useTransition } from 'react'
import { setLocale } from '@/i18n/actions'
import { LOCALES, type Locale } from '@/i18n/resolve-locale'
import { cn } from '@/lib/utils'

const LOCALE_LABELS: Record<Locale, string> = { es: 'Español', en: 'English' }

/** `onChange` runs before the switch (e.g. to persist `user_settings.locale`); it must handle its own errors. */
export function LocaleSwitcher({ onChange }: { onChange?: (locale: Locale) => void | Promise<void> }) {
  const t = useTranslations('preferences')
  const current = useLocale()
  const router = useRouter()
  const [pending, startTransition] = useTransition()

  function choose(locale: Locale) {
    if (locale === current) return
    startTransition(async () => {
      await onChange?.(locale)
      await setLocale(locale)
      router.refresh()
    })
  }

  return (
    <div
      role="group"
      aria-label={t('language')}
      aria-busy={pending}
      className="inline-flex gap-1 rounded-[10px] bg-surface-2 p-1"
    >
      {LOCALES.map((locale) => {
        const selected = locale === current
        return (
          <button
            key={locale}
            type="button"
            lang={locale}
            aria-pressed={selected}
            disabled={pending}
            onClick={() => choose(locale)}
            className={cn(
              'min-h-11 rounded-lg px-3 text-sm font-medium text-text-muted transition-colors duration-150 hover:text-foreground motion-reduce:transition-none',
              selected && 'bg-surface text-foreground shadow-card',
            )}
          >
            {LOCALE_LABELS[locale]}
          </button>
        )
      })}
    </div>
  )
}
