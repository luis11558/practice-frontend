import { beforeEach, describe, expect, it, vi } from 'vitest'

const reset = vi.hoisted(() => vi.fn())

vi.mock('next/headers', () => ({
  headers: async () => new Headers({ host: 'localhost:3000' }),
  cookies: async () => ({}),
}))
vi.mock('next/navigation', () => ({ redirect: vi.fn() }))
vi.mock('@/lib/env', () => ({ getPublicEnv: () => ({ NEXT_PUBLIC_AUTH_GOOGLE_ENABLED: false }) }))
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => ({ auth: { resetPasswordForEmail: reset } }) }))

import { requestPasswordReset } from './actions'

const form = (email: string) => {
  const data = new FormData()
  data.set('email', email)
  return data
}

describe('requestPasswordReset: no user enumeration (verify T4.1b, S2 recovery)', () => {
  beforeEach(() => reset.mockReset())

  it('answers "sent" even when GoTrue throttles a registered address', async () => {
    reset.mockResolvedValue({ error: { status: 429, code: 'over_email_send_rate_limit', name: 'AuthApiError' } })
    expect(await requestPasswordReset({ status: 'idle' }, form('a@b.co'))).toEqual({ status: 'sent', email: 'a@b.co' })
  })

  it('answers "sent" for an unknown address', async () => {
    reset.mockResolvedValue({ error: null })
    expect(await requestPasswordReset({ status: 'idle' }, form('nobody@b.co'))).toEqual({
      status: 'sent',
      email: 'nobody@b.co',
    })
  })

  it('still surfaces a transport failure', async () => {
    reset.mockResolvedValue({ error: { status: 0, name: 'AuthRetryableFetchError' } })
    const result = await requestPasswordReset({ status: 'idle' }, form('a@b.co'))
    expect(result).toMatchObject({ status: 'error', error: 'network' })
  })
})
