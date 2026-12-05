// @vitest-environment jsdom
import 'fake-indexeddb/auto'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { NextIntlClientProvider } from 'next-intl'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { OfflineContext, type OfflineContextValue } from '@/features/offline/context'
import { ACTIVE_KEY } from '@/lib/practice/storage'
import en from '@/messages/en.json'
import es from '@/messages/es.json'
import { LogoutForm } from './logout-form'

const wipe = vi.fn()
const trigger = vi.fn()

beforeEach(() => {
  wipe.mockReset().mockResolvedValue(undefined)
  trigger.mockReset()
  localStorage.clear()
})
afterEach(cleanup)

function renderForm(
  action: () => Promise<void>,
  snapshot: { pending: number; attention: number; online?: boolean } | null,
  messages = es,
) {
  const value = snapshot
    ? ({ wipe, controller: { trigger }, snapshot: { online: true, ...snapshot } } as unknown as OfflineContextValue)
    : null
  return render(
    <NextIntlClientProvider locale="es" messages={messages}>
      <OfflineContext.Provider value={value}>
        <LogoutForm action={action} label="Cerrar sesión" />
      </OfflineContext.Provider>
    </NextIntlClientProvider>,
  )
}

describe('LogoutForm (logout wipes the per-user offline data)', () => {
  it('wipes everything first and only then runs the sign-out action', async () => {
    const order: string[] = []
    wipe.mockImplementation(async () => void order.push('wipe'))
    const action = vi.fn(async () => void order.push('action'))
    renderForm(action, { pending: 0, attention: 0 })
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar sesión' }))
    await waitFor(() => expect(action).toHaveBeenCalled())
    expect(order).toEqual(['wipe', 'action'])
  })

  it('still signs out when the wipe throws', async () => {
    wipe.mockRejectedValue(new Error('boom'))
    const action = vi.fn(async () => undefined)
    renderForm(action, { pending: 0, attention: 0 })
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar sesión' }))
    await waitFor(() => expect(action).toHaveBeenCalled())
  })

  it('unsynced practices: asks first, and cancelling changes nothing', async () => {
    const action = vi.fn(async () => undefined)
    renderForm(action, { pending: 2, attention: 1 })
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar sesión' }))
    expect(screen.getByRole('alertdialog').textContent).toContain('Tienes 3 prácticas sin sincronizar')
    expect(wipe).not.toHaveBeenCalled()
    expect(action).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }))
    expect(screen.getByRole('button', { name: 'Cerrar sesión' })).toBeTruthy()
    expect(wipe).not.toHaveBeenCalled()
  })

  it('unsynced practices: “Sincronizar primero” tries to send them; discarding wipes then signs out', async () => {
    const action = vi.fn(async () => undefined)
    renderForm(action, { pending: 1, attention: 0 })
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar sesión' }))
    fireEvent.click(screen.getByRole('button', { name: 'Sincronizar primero' }))
    expect(trigger).toHaveBeenCalledWith('manual')
    expect(wipe).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Descartar y cerrar sesión' }))
    await waitFor(() => expect(action).toHaveBeenCalled())
    expect(wipe).toHaveBeenCalledOnce()
  })

  it('offline there is no “Sincronizar primero”', () => {
    renderForm(
      vi.fn(async () => undefined),
      { pending: 1, attention: 0, online: false },
    )
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar sesión' }))
    expect(screen.queryByRole('button', { name: 'Sincronizar primero' })).toBeNull()
  })

  it('without the offline provider it still wipes this device (active practice, markers) before signing out', async () => {
    localStorage.setItem(ACTIVE_KEY, '{"clientId":"x"}')
    localStorage.setItem('practice.offline.user', 'u1')
    const action = vi.fn(async () => undefined)
    renderForm(action, null)
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar sesión' }))
    await waitFor(() => expect(action).toHaveBeenCalled())
    expect(localStorage.getItem(ACTIVE_KEY)).toBeNull()
    expect(localStorage.getItem('practice.offline.user')).toBeNull()
  })

  it('is English too', () => {
    renderForm(
      vi.fn(async () => undefined),
      { pending: 1, attention: 0 },
      en,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar sesión' }))
    expect(screen.getByRole('alertdialog').textContent).toContain('You have 1 practice that is not synced')
  })
})
