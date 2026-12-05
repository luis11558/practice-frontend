import { describe, expect, it } from 'vitest'
import { DEFAULT_LOCALE, isLocale, resolveLocale } from './resolve-locale'

describe('isLocale', () => {
  it('recognises supported locales only', () => {
    expect(isLocale('es')).toBe(true)
    expect(isLocale('en')).toBe(true)
    expect(isLocale('fr')).toBe(false)
    expect(isLocale(undefined)).toBe(false)
  })
})

describe('resolveLocale', () => {
  it('defaults to es', () => {
    expect(DEFAULT_LOCALE).toBe('es')
    expect(resolveLocale({})).toBe('es')
  })

  it('prefers the NEXT_LOCALE cookie over Accept-Language', () => {
    expect(resolveLocale({ cookie: 'en', acceptLanguage: 'es-ES,es;q=0.9' })).toBe('en')
    expect(resolveLocale({ cookie: 'es', acceptLanguage: 'en-US,en;q=0.9' })).toBe('es')
  })

  it('ignores an unsupported cookie and falls through to Accept-Language', () => {
    expect(resolveLocale({ cookie: 'fr', acceptLanguage: 'en-US' })).toBe('en')
  })

  it('uses Accept-Language by quality, matching on the primary subtag', () => {
    expect(resolveLocale({ acceptLanguage: 'en-US,en;q=0.9,es;q=0.8' })).toBe('en')
    expect(resolveLocale({ acceptLanguage: 'fr;q=0.9,en;q=0.5,es;q=0.4' })).toBe('en')
    expect(resolveLocale({ acceptLanguage: 'es-MX;q=0.4,en;q=0.9' })).toBe('en')
  })

  it('skips unsupported languages and q=0 entries', () => {
    expect(resolveLocale({ acceptLanguage: 'fr-FR,de;q=0.8' })).toBe('es')
    expect(resolveLocale({ acceptLanguage: 'en;q=0,es' })).toBe('es')
  })

  it('falls back to es for wildcard, empty or malformed headers', () => {
    expect(resolveLocale({ acceptLanguage: '*' })).toBe('es')
    expect(resolveLocale({ acceptLanguage: '' })).toBe('es')
    expect(resolveLocale({ acceptLanguage: ';;;,,q=' })).toBe('es')
  })
})
