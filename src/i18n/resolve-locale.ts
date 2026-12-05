export const LOCALES = ['es', 'en'] as const
export type Locale = (typeof LOCALES)[number]
export const DEFAULT_LOCALE: Locale = 'es'
export const LOCALE_COOKIE = 'NEXT_LOCALE'

export function isLocale(value: unknown): value is Locale {
  return typeof value === 'string' && (LOCALES as readonly string[]).includes(value)
}

/** Supported locale with the highest quality in an `Accept-Language` header (primary subtag match). */
function fromAcceptLanguage(header: string): Locale | undefined {
  const candidates = header
    .split(',')
    .map((part, index) => {
      const [tag = '', ...params] = part.trim().split(';')
      const qParam = params.map((p) => p.trim()).find((p) => p.startsWith('q='))
      const q = qParam ? Number(qParam.slice(2)) : 1
      return { primary: tag.trim().toLowerCase().split('-')[0] ?? '', q, index }
    })
    .filter((c) => isLocale(c.primary) && Number.isFinite(c.q) && c.q > 0)
    .sort((a, b) => b.q - a.q || a.index - b.index)
  const best = candidates[0]
  return best && isLocale(best.primary) ? best.primary : undefined
}

/**
 * ADR-014 resolution order: `NEXT_LOCALE` cookie → `Accept-Language` → `es`.
 * (`user_settings.locale` will slot in between the two once the profile exists.)
 */
export function resolveLocale(input: {
  cookie?: string | undefined
  acceptLanguage?: string | null | undefined
}): Locale {
  if (isLocale(input.cookie)) return input.cookie
  if (input.acceptLanguage) {
    const match = fromAcceptLanguage(input.acceptLanguage)
    if (match) return match
  }
  return DEFAULT_LOCALE
}
