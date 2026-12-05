import { describe, expect, it } from 'vitest'
import { parsePublicEnv, parseServerEnv, productionEnvProblems } from './env'

const validPublic = {
  NEXT_PUBLIC_SUPABASE_URL: 'http://localhost:54321',
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_dummy',
  NEXT_PUBLIC_API_URL: 'http://localhost:8000',
}

describe('parsePublicEnv', () => {
  it('accepts valid values and defaults the Google flag to false', () => {
    const env = parsePublicEnv(validPublic)
    expect(env).toEqual({
      NEXT_PUBLIC_SUPABASE_URL: 'http://localhost:54321',
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_dummy',
      NEXT_PUBLIC_API_URL: 'http://localhost:8000',
      NEXT_PUBLIC_AUTH_GOOGLE_ENABLED: false,
    })
  })

  it.each([
    ['true', true],
    ['1', true],
    ['false', false],
    ['0', false],
    ['', false],
  ])('parses NEXT_PUBLIC_AUTH_GOOGLE_ENABLED=%j as %s', (raw, expected) => {
    const env = parsePublicEnv({ ...validPublic, NEXT_PUBLIC_AUTH_GOOGLE_ENABLED: raw })
    expect(env.NEXT_PUBLIC_AUTH_GOOGLE_ENABLED).toBe(expected)
  })

  it('rejects an unrecognised boolean', () => {
    expect(() => parsePublicEnv({ ...validPublic, NEXT_PUBLIC_AUTH_GOOGLE_ENABLED: 'maybe' })).toThrow(
      /NEXT_PUBLIC_AUTH_GOOGLE_ENABLED/,
    )
  })

  it('reports every missing required variable by name', () => {
    expect(() => parsePublicEnv({})).toThrow(
      /NEXT_PUBLIC_SUPABASE_URL[\s\S]*NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY[\s\S]*NEXT_PUBLIC_API_URL/,
    )
  })

  it('rejects a value that is not a URL', () => {
    expect(() => parsePublicEnv({ ...validPublic, NEXT_PUBLIC_API_URL: 'not-a-url' })).toThrow(/NEXT_PUBLIC_API_URL/)
  })
})

describe('parseServerEnv', () => {
  it('treats both internal URLs as optional', () => {
    expect(parseServerEnv({})).toEqual({ SUPABASE_INTERNAL_URL: undefined, API_INTERNAL_URL: undefined })
  })

  it('treats empty strings as unset', () => {
    expect(parseServerEnv({ SUPABASE_INTERNAL_URL: '', API_INTERNAL_URL: '' })).toEqual({
      SUPABASE_INTERNAL_URL: undefined,
      API_INTERNAL_URL: undefined,
    })
  })

  it('accepts valid internal URLs', () => {
    const env = parseServerEnv({
      SUPABASE_INTERNAL_URL: 'http://supabase_kong_practice:8000',
      API_INTERNAL_URL: 'http://backend:8000',
    })
    expect(env.SUPABASE_INTERNAL_URL).toBe('http://supabase_kong_practice:8000')
    expect(env.API_INTERNAL_URL).toBe('http://backend:8000')
  })

  it('rejects an invalid internal URL', () => {
    expect(() => parseServerEnv({ API_INTERNAL_URL: 'backend' })).toThrow(/API_INTERNAL_URL/)
  })
})

describe('productionEnvProblems', () => {
  const prod = {
    NEXT_PUBLIC_SUPABASE_URL: 'https://abc.supabase.co',
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_real',
    NEXT_PUBLIC_API_URL: 'https://api.practice.example',
    NEXT_PUBLIC_AUTH_GOOGLE_ENABLED: false,
  }

  it('accepts https URLs and a real key', () => {
    expect(productionEnvProblems(prod)).toEqual([])
  })

  it('rejects http and loopback URLs', () => {
    const problems = productionEnvProblems({
      ...prod,
      NEXT_PUBLIC_SUPABASE_URL: 'http://localhost:54321',
      NEXT_PUBLIC_API_URL: 'http://api.practice.example',
    })
    expect(problems).toHaveLength(2)
    expect(problems.join('\n')).toMatch(/NEXT_PUBLIC_SUPABASE_URL[\s\S]*NEXT_PUBLIC_API_URL/)
  })

  it('rejects the CI/template placeholder keys', () => {
    expect(
      productionEnvProblems({ ...prod, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_ci_dummy' }),
    ).toHaveLength(1)
    expect(
      productionEnvProblems({ ...prod, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_replace_me' }),
    ).toHaveLength(1)
  })

  it('rejects a secret key in a public variable', () => {
    expect(productionEnvProblems({ ...prod, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'sb_secret_abc' })).toHaveLength(1)
  })
})
