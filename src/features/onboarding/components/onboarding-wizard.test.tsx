// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { NextIntlClientProvider } from 'next-intl'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import es from '@/messages/es.json'
import type { Catalog, Me } from '../types'

const rpc = vi.hoisted(() => vi.fn())
const router = vi.hoisted(() => ({ replace: vi.fn(), refresh: vi.fn() }))

vi.mock('@/lib/supabase/client', () => ({ createClient: () => ({ rpc }) }))
vi.mock('next/navigation', () => ({ useRouter: () => router }))

import { OnboardingWizard } from './onboarding-wizard'

const me: Me = {
  email: 'a@b.co',
  profile: {
    nickname: null,
    display_name: 'Luis',
    country_code: null,
    timezone: 'America/Bogota',
    onboarding_completed_at: null,
  },
  settings: { profile_visibility: 'private', stats_visibility: 'private' },
}
const catalog: Catalog = {
  items: [
    { id: 'cello', slug: 'cello', family: 'bowed_strings', name: 'Violonchelo', sort_order: 1 },
    { id: 'viola', slug: 'viola', family: 'bowed_strings', name: 'Viola', sort_order: 2 },
  ],
}

const renderWizard = () =>
  render(
    <NextIntlClientProvider locale="es" messages={es}>
      <OnboardingWizard me={me} catalog={catalog} />
    </NextIntlClientProvider>,
  )

const next = () => fireEvent.click(screen.getByRole('button', { name: 'Continuar' }))

async function reachPrivacy() {
  fireEvent.change(screen.getByLabelText('Nickname'), { target: { value: 'Luis.Cello' } })
  await waitFor(() => expect(screen.getByText('Este nickname está disponible.')).toBeTruthy())
  next()
  fireEvent.click(screen.getAllByRole('button', { name: 'Principal' })[0]!)
  next()
}

describe('OnboardingWizard (S2 §5, §6)', () => {
  beforeEach(() => {
    rpc.mockReset()
    router.replace.mockReset()
    rpc.mockImplementation((fn: string) =>
      Promise.resolve(fn === 'is_nickname_available' ? { data: true, error: null } : { data: null, error: null }),
    )
  })
  afterEach(cleanup)

  it('does not let the user continue without a valid nickname', () => {
    renderWizard()
    expect((screen.getByRole('button', { name: 'Continuar' }) as HTMLButtonElement).disabled).toBe(true)
  })

  it('has NO privacy option preselected and keeps the final button disabled until both are chosen', async () => {
    renderWizard()
    await reachPrivacy()

    const radios = screen.getAllByRole('radio') as HTMLInputElement[]
    expect(radios).toHaveLength(6)
    expect(radios.every((radio) => !radio.checked)).toBe(true)
    const finish = screen.getByRole('button', { name: 'Empezar a practicar' }) as HTMLButtonElement
    expect(finish.disabled).toBe(true)
    expect(screen.getByText('Elige quién ve tu perfil y tus estadísticas para continuar.')).toBeTruthy()

    fireEvent.click(screen.getByLabelText('Público'))
    expect(finish.disabled).toBe(true)
    fireEvent.click(screen.getByLabelText('Privadas'))
    expect(finish.disabled).toBe(false)
  })

  it('calls complete_onboarding once with the contract arguments and then goes home', async () => {
    renderWizard()
    await reachPrivacy()
    fireEvent.click(screen.getByLabelText('Solo amigos', { selector: 'input[name="profileVisibility"]' }))
    fireEvent.click(screen.getByLabelText('Privadas'))
    fireEvent.click(screen.getByRole('button', { name: 'Empezar a practicar' }))

    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/'))
    const calls = rpc.mock.calls.filter(([fn]) => fn === 'complete_onboarding')
    expect(calls).toHaveLength(1)
    expect(calls[0]![1]).toEqual({
      p_nickname: 'luis.cello',
      p_display_name: 'Luis',
      p_country_code: null,
      p_timezone: 'America/Bogota',
      p_primary_instrument_id: 'cello',
      p_secondary_instrument_ids: [],
      p_profile_visibility: 'friends',
      p_stats_visibility: 'private',
    })
  })

  it('goes back to the profile step with an error when the nickname was taken meanwhile, keeping typed data', async () => {
    rpc.mockImplementation((fn: string) =>
      Promise.resolve(
        fn === 'is_nickname_available'
          ? { data: true, error: null }
          : { data: null, error: { code: '23505', message: 'nickname_taken' } },
      ),
    )
    renderWizard()
    await reachPrivacy()
    fireEvent.click(screen.getByLabelText('Público'))
    fireEvent.click(screen.getByLabelText('Públicas'))
    fireEvent.click(screen.getByRole('button', { name: 'Empezar a practicar' }))

    await waitFor(() => expect(screen.getAllByText(/ya está en uso/).length).toBeGreaterThan(0))
    expect((screen.getByLabelText('Nickname') as HTMLInputElement).value).toBe('Luis.Cello')
    expect(router.replace).not.toHaveBeenCalled()
  })
})
