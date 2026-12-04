import { describe, expect, it } from 'vitest'
import en from './en.json'
import es from './es.json'

function keys(value: unknown, prefix = ''): string[] {
  if (typeof value !== 'object' || value === null) return [prefix]
  return Object.entries(value).flatMap(([k, v]) => keys(v, prefix ? `${prefix}.${k}` : k))
}

function strings(value: unknown): string[] {
  if (typeof value === 'string') return [value]
  if (typeof value !== 'object' || value === null) return []
  return Object.values(value).flatMap(strings)
}

describe('message catalogs (S5: es + en)', () => {
  it('have exactly the same keys', () => {
    expect(keys(es).sort()).toEqual(keys(en).sort())
  })

  it('have no empty strings', () => {
    for (const text of [...strings(es), ...strings(en)]) expect(text.trim()).not.toBe('')
  })

  it('use the same ICU placeholders in both languages', () => {
    const placeholders = (text: string) => [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort()
    const flatEs = Object.fromEntries(
      keys(es).map((k) => [k, k.split('.').reduce<unknown>((o, p) => (o as Record<string, unknown>)[p], es) as string]),
    )
    const flatEn = Object.fromEntries(
      keys(en).map((k) => [k, k.split('.').reduce<unknown>((o, p) => (o as Record<string, unknown>)[p], en) as string]),
    )
    for (const key of Object.keys(flatEs))
      expect(placeholders(flatEs[key] ?? '')).toEqual(placeholders(flatEn[key] ?? ''))
  })

  it('keeps Spanish neutral (no voseo)', () => {
    const voseo =
      /\b(vos|tenés|podés|querés|sos|practicá|elegí|escribí|iniciá|registrate|ingresá|hacé|mirá|usá|cerrá)\b/i
    for (const text of strings(es)) expect(text).not.toMatch(voseo)
  })
})
