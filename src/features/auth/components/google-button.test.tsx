import { beforeEach, describe, expect, it, vi } from 'vitest'

const env = vi.hoisted(() => ({ enabled: false }))

vi.mock('@/lib/env', () => ({ getPublicEnv: () => ({ NEXT_PUBLIC_AUTH_GOOGLE_ENABLED: env.enabled }) }))
vi.mock('../actions', () => ({ signInWithGoogle: vi.fn() }))
vi.mock('next-intl/server', () => ({ getTranslations: async () => (key: string) => key }))

import { GoogleButton } from './google-button'

describe('GoogleButton (S6, ADR-015)', () => {
  beforeEach(() => {
    env.enabled = false
  })

  it('renders nothing when the flag is off', async () => {
    expect(await GoogleButton({ next: '/', mode: 'login' })).toBeNull()
    expect(await GoogleButton({ next: '/', mode: 'register' })).toBeNull()
  })

  it('renders the button when the flag is on', async () => {
    env.enabled = true
    expect(await GoogleButton({ next: '/', mode: 'login' })).not.toBeNull()
  })
})
