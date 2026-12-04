import { describe, expect, it } from 'vitest'
import { resolveServerSupabaseUrl, SUPABASE_AUTH_COOKIE_NAME } from './config'

describe('supabase config', () => {
  it('uses a fixed cookie name', () => {
    expect(SUPABASE_AUTH_COOKIE_NAME).toBe('sb-practice-auth-token')
  })

  it('prefers the internal URL on the server', () => {
    expect(
      resolveServerSupabaseUrl({
        NEXT_PUBLIC_SUPABASE_URL: 'http://localhost:54321',
        SUPABASE_INTERNAL_URL: 'http://supabase_kong_practice:8000',
      }),
    ).toBe('http://supabase_kong_practice:8000')
  })

  it('falls back to the public URL', () => {
    expect(resolveServerSupabaseUrl({ NEXT_PUBLIC_SUPABASE_URL: 'http://localhost:54321' })).toBe(
      'http://localhost:54321',
    )
  })
})
