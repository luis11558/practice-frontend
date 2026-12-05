import { resolveLocale, type Locale } from '@/i18n/resolve-locale'

/** The locale the offline shell speaks: the `NEXT_LOCALE` cookie the user chose, else the browser languages, else Spanish. */
export function pickShellLocale(cookieHeader: string, languages: readonly string[]): Locale {
  const cookie = cookieHeader
    .split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith('NEXT_LOCALE='))
    ?.slice('NEXT_LOCALE='.length)
  return resolveLocale({ cookie, acceptLanguage: languages.join(',') })
}
