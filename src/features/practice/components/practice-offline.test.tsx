// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { NextIntlClientProvider } from 'next-intl'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { OfflineContext, type OfflineContextValue } from '@/features/offline/context'
import { ApiError } from '@/lib/api/errors'
import { ACTIVE_KEY, readActiveSession } from '@/lib/practice/storage'
import es from '@/messages/es.json'
import type { PracticeData } from '../data'
import { PracticeScreen } from './practice-screen'

const router = vi.hoisted(() => ({ replace: vi.fn(), push: vi.fn(), refresh: vi.fn() }))
const api = vi.hoisted(() => ({ post: vi.fn() }))
vi.mock('next/navigation', () => ({ useRouter: () => router, usePathname: () => '/practice' }))
vi.mock('@/lib/api/browser', () => ({ createBrowserApiClient: () => api }))

const T0 = Date.UTC(2026, 2, 1, 18, 0, 0)
const VIOLIN = 'a0000000-0000-4000-8000-000000000001'
const props: PracticeData = {
  instruments: [{ id: VIOLIN, name: 'Violín', family: 'bowed_strings', isPrimary: true }],
  defaultInstrumentId: VIOLIN,
  defaultMode: 'stopwatch',
  defaultCountdownSeconds: 1800,
  keepScreenAwake: false,
}

const enqueue = vi.fn()
const offlineValue = { controller: { enqueue } } as unknown as OfflineContextValue

function renderScreen(withOffline = true) {
  const screenUi = (
    <NextIntlClientProvider locale="es" messages={es} timeZone="UTC">
      <PracticeScreen {...props} />
    </NextIntlClientProvider>
  )
  return render(
    withOffline ? <OfflineContext.Provider value={offlineValue}>{screenUi}</OfflineContext.Provider> : screenUi,
  )
}

function finishAfter(ms: number) {
  fireEvent.click(screen.getByRole('button', { name: 'Iniciar práctica' }))
  act(() => void vi.setSystemTime(T0 + ms))
  fireEvent.click(screen.getByRole('button', { name: 'Finalizar' }))
}
const save = () => fireEvent.click(screen.getByRole('button', { name: 'Guardar práctica' }))
const setOnline = (value: boolean) => Object.defineProperty(navigator, 'onLine', { value, configurable: true })

beforeEach(() => {
  localStorage.clear()
  enqueue.mockReset().mockResolvedValue('queued')
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(T0)
  setOnline(true)
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  setOnline(true)
})

describe('saving a practice without connection', () => {
  it('offline: stores the full payload in the outbox, never calls the API, and tells the user it is pending', async () => {
    setOnline(false)
    renderScreen()
    finishAfter(30 * 60_000)
    const clientId = readActiveSession()!.clientId
    save()
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/?saved=1800&pending=1'))
    expect(api.post).not.toHaveBeenCalled()
    expect(enqueue).toHaveBeenCalledOnce()
    expect(enqueue.mock.calls[0]![0]).toMatchObject({
      client_id: clientId,
      instrument_id: VIOLIN,
      source: 'timer',
      measured_seconds: 1800,
      duration_seconds: 1800,
      started_at: new Date(T0).toISOString(),
      ended_at: new Date(T0 + 30 * 60_000).toISOString(),
    })
    expect(localStorage.getItem(ACTIVE_KEY)).toBeNull() // safely in the outbox now
  })

  it.each([
    ['a network failure', new ApiError({ status: 0, code: 'NETWORK_ERROR', message: 'down' })],
    ['a server error', new ApiError({ status: 503, code: 'SERVICE_UNAVAILABLE', message: 'down' })],
    ['rate limiting', new ApiError({ status: 429, code: 'RATE_LIMITED', message: 'slow' })],
  ])('online but %s: the practice is queued instead of showing an error', async (_name, error) => {
    api.post.mockRejectedValueOnce(error)
    renderScreen()
    finishAfter(60_000)
    save()
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/?saved=60&pending=1'))
    expect(api.post).toHaveBeenCalledTimes(1)
    expect(enqueue).toHaveBeenCalledOnce()
    expect(localStorage.getItem(ACTIVE_KEY)).toBeNull()
  })

  it.each([
    [{ status: 422, code: 'SESSION_IN_FUTURE' }, /no puede terminar en el futuro/],
    [{ status: 401, code: 'UNAUTHORIZED' }, /sesión expiró/],
  ])('a refusal %j is NOT queued: it shows the error and keeps the practice', async (init, text) => {
    api.post.mockRejectedValueOnce(new ApiError({ ...init, message: 'x' }))
    renderScreen()
    finishAfter(60_000)
    save()
    await waitFor(() => expect(screen.getByRole('alert').textContent).toMatch(text))
    expect(enqueue).not.toHaveBeenCalled()
    expect(readActiveSession()?.status).toBe('finishing')
    expect(router.replace).not.toHaveBeenCalled()
  })

  it('if the practice cannot be stored on the device either, it stays in the summary with the error', async () => {
    setOnline(false)
    enqueue.mockRejectedValueOnce(new Error('quota exceeded'))
    api.post.mockRejectedValueOnce(new ApiError({ status: 0, code: 'NETWORK_ERROR', message: 'down' }))
    renderScreen()
    finishAfter(60_000)
    save()
    await waitFor(() => expect(screen.getByRole('alert').textContent).toMatch(/sigue guardada en este dispositivo/))
    expect(readActiveSession()?.status).toBe('finishing')
    expect(router.replace).not.toHaveBeenCalled()
  })

  it('PRESERVE: online and healthy it still posts once, goes Home without the pending flag and queues nothing', async () => {
    api.post.mockResolvedValue({ id: 's1' })
    renderScreen()
    finishAfter(60_000)
    save()
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/?saved=60'))
    expect(api.post).toHaveBeenCalledTimes(1)
    expect(enqueue).not.toHaveBeenCalled()
  })

  it('PRESERVE: without the offline layer a network failure keeps the old behaviour (error, retry by hand)', async () => {
    api.post.mockRejectedValueOnce(new ApiError({ status: 0, code: 'NETWORK_ERROR', message: 'down' }))
    renderScreen(false)
    finishAfter(60_000)
    save()
    await waitFor(() => expect(screen.getByRole('alert').textContent).toMatch(/sigue guardada en este dispositivo/))
    expect(router.replace).not.toHaveBeenCalled()
  })
})
