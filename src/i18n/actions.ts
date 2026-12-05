'use server'

import { cookies } from 'next/headers'
import { isLocale, LOCALE_COOKIE } from './resolve-locale'

/** Persists the chosen locale in the `NEXT_LOCALE` cookie (one year). The caller refreshes the route. */
export async function setLocale(locale: string): Promise<void> {
  if (!isLocale(locale)) return
  const cookieStore = await cookies()
  cookieStore.set(LOCALE_COOKIE, locale, { path: '/', maxAge: 60 * 60 * 24 * 365, sameSite: 'lax' })
}
