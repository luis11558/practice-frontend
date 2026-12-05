// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { NextIntlClientProvider } from 'next-intl'
import type { ReactElement } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '@/lib/api/errors'
import { ACTIVE_KEY, readActiveSession } from '@/lib/practice/storage'
import en from '@/messages/en.json'
import es from '@/messages/es.json'
import type { PracticeData } from '../data'
import { PracticeScreen } from './practice-screen'

const router = vi.hoisted(() => ({ replace: vi.fn(), push: vi.fn(), refresh: vi.fn() }))
const api = vi.hoisted(() => ({ post: vi.fn() }))
vi.mock('next/navigation', () => ({ useRouter: () => router, usePathname: () => '/practice' }))
vi.mock('@/lib/api/browser', () => ({ createBrowserApiClient: () => api }))

const T0 = Date.UTC(2026, 2, 1, 18, 0, 0)
const VIOLIN = 'a0000000-0000-4000-8000-000000000001'
const PIANO = 'a0000000-0000-4000-8000-000000000002'
const instruments = [
  { id: VIOLIN, name: 'Violín', family: 'bowed_strings', isPrimary: true },
  { id: PIANO, name: 'Piano', family: 'keyboards', isPrimary: false },
]
const props: PracticeData = {
  instruments,
  defaultInstrumentId: VIOLIN,
  defaultMode: 'stopwatch',
  defaultCountdownSeconds: 1800,
  keepScreenAwake: true,
}

function renderScreen(overrides: Partial<PracticeData> = {}, messages: Record<string, unknown> = es) {
  const ui: ReactElement = (
    <NextIntlClientProvider locale="es" messages={messages} timeZone="UTC">
      <PracticeScreen {...props} {...overrides} />
    </NextIntlClientProvider>
  )
  return render(ui)
}

const at = (ms: number) => act(() => void vi.setSystemTime(T0 + ms))

beforeEach(() => {
  localStorage.clear()
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(T0)
})

afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

describe('setup', () => {
  it('pre-selects the default instrument and starts a free stopwatch', () => {
    renderScreen({ defaultInstrumentId: PIANO })
    expect((screen.getByLabelText('Instrumento') as HTMLSelectElement).value).toBe(PIANO)
    fireEvent.click(screen.getByRole('button', { name: 'Iniciar práctica' }))
    expect(screen.getByRole('timer').textContent).toBe('00:00')
    const stored = readActiveSession()
    expect(stored).toMatchObject({ instrumentId: PIANO, mode: 'stopwatch', status: 'running', targetSeconds: null })
    expect(stored?.clientId).toMatch(/[0-9a-f-]{36}/)
  })

  it('countdown starts from the preset and defaults to the user preference', () => {
    renderScreen({ defaultMode: 'countdown', defaultCountdownSeconds: 45 * 60 })
    expect(screen.getByRole('button', { name: '45 min' }).getAttribute('aria-pressed')).toBe('true')
    fireEvent.click(screen.getByRole('button', { name: 'Iniciar práctica' }))
    expect(screen.getByRole('timer').textContent).toBe('45:00')
    expect(readActiveSession()).toMatchObject({ mode: 'countdown', targetSeconds: 2700 })
  })

  it('a custom countdown needs a valid number of minutes', () => {
    renderScreen({ defaultMode: 'countdown', defaultCountdownSeconds: 25 * 60 })
    const start = screen.getByRole('button', { name: 'Iniciar práctica' }) as HTMLButtonElement
    const minutes = screen.getByLabelText('Minutos')
    fireEvent.change(minutes, { target: { value: '0' } })
    expect(start.disabled).toBe(true)
    fireEvent.change(minutes, { target: { value: '721' } })
    expect(start.disabled).toBe(true)
    fireEvent.change(minutes, { target: { value: '25' } })
    expect(start.disabled).toBe(false)
  })

  it('without instruments it sends the user to the profile instead of starting', () => {
    renderScreen({ instruments: [], defaultInstrumentId: null })
    expect(screen.queryByRole('button', { name: 'Iniciar práctica' })).toBeNull()
    expect(screen.getByRole('link', { name: 'Ir al perfil' }).getAttribute('href')).toBe('/profile')
  })
})

describe('timer', () => {
  function start() {
    fireEvent.click(screen.getByRole('button', { name: 'Iniciar práctica' }))
  }

  it('shows the real elapsed time after the tab slept (timestamps, not ticks)', async () => {
    renderScreen()
    start()
    at(37 * 60_000 + 5_000) // nothing ticked in between
    await waitFor(() => expect(screen.getByRole('timer').textContent).toBe('37:05'))
  })

  it('survives a reload: the active session is restored from localStorage', async () => {
    const first = renderScreen()
    start()
    first.unmount()
    at(90_000)
    renderScreen()
    await waitFor(() => expect(screen.getByRole('timer').textContent).toBe('01:30'))
    expect(screen.queryByRole('button', { name: 'Iniciar práctica' })).toBeNull()
  })

  it('pause freezes the clock and resume continues it', async () => {
    renderScreen()
    start()
    at(60_000)
    fireEvent.click(screen.getByRole('button', { name: 'Pausar' }))
    expect(readActiveSession()?.status).toBe('paused')
    at(10 * 60_000)
    expect(screen.getByRole('timer').textContent).toBe('01:00')
    fireEvent.click(screen.getByRole('button', { name: 'Reanudar' }))
    at(10 * 60_000 + 30_000)
    await waitFor(() => expect(screen.getByRole('timer').textContent).toBe('01:30'))
  })

  it('the countdown reaches the goal, keeps counting and never finishes by itself', async () => {
    renderScreen({ defaultMode: 'countdown', defaultCountdownSeconds: 15 * 60 })
    start()
    at(15 * 60_000 + 133_000)
    await waitFor(() => expect(screen.getByRole('timer').textContent).toBe('+02:13'))
    expect(screen.getAllByText('Objetivo cumplido').length).toBeGreaterThan(0)
    expect(readActiveSession()?.status).toBe('running')
  })

  it('warns before leaving only while the clock is running', () => {
    const add = vi.spyOn(window, 'addEventListener')
    renderScreen()
    start()
    expect(add.mock.calls.some(([name]) => name === 'beforeunload')).toBe(true)
    const event = new Event('beforeunload', { cancelable: true })
    window.dispatchEvent(event)
    expect(event.defaultPrevented).toBe(true)
    fireEvent.click(screen.getByRole('button', { name: 'Pausar' }))
    const after = new Event('beforeunload', { cancelable: true })
    window.dispatchEvent(after)
    expect(after.defaultPrevented).toBe(false)
  })

  it('asks for the screen wake lock while running when the preference is on', async () => {
    const release = vi.fn(() => Promise.resolve())
    const request = vi.fn(() => Promise.resolve({ released: false, release }))
    Object.defineProperty(navigator, 'wakeLock', { value: { request }, configurable: true })
    try {
      renderScreen()
      start()
      await waitFor(() => expect(request).toHaveBeenCalledWith('screen'))
      fireEvent.click(screen.getByRole('button', { name: 'Pausar' }))
      await waitFor(() => expect(release).toHaveBeenCalled())
    } finally {
      Reflect.deleteProperty(navigator, 'wakeLock')
    }
  })

  it('does not request the wake lock when the preference is off', () => {
    const request = vi.fn()
    Object.defineProperty(navigator, 'wakeLock', { value: { request }, configurable: true })
    try {
      renderScreen({ keepScreenAwake: false })
      start()
      expect(request).not.toHaveBeenCalled()
    } finally {
      Reflect.deleteProperty(navigator, 'wakeLock')
    }
  })

  it('exposes the clock as a non-live timer and a polite status that does not chatter', async () => {
    renderScreen()
    start()
    const timer = screen.getByRole('timer')
    expect(timer.getAttribute('aria-live')).toBe('off')
    const status = screen.getAllByRole('status').find((node) => node.classList.contains('sr-only'))!
    expect(status.textContent).toBe('Práctica iniciada')
    at(3 * 60_000 + 20_000)
    await waitFor(() => expect(timer.textContent).toBe('03:20'))
    expect(status.textContent).toBe('Práctica iniciada') // minutes 1..4 say nothing new
    at(5 * 60_000 + 1000)
    await waitFor(() => expect(status.textContent).toBe('5 minutos de práctica'))
  })
})

describe('summary and saving', () => {
  function finishAfter(ms: number) {
    fireEvent.click(screen.getByRole('button', { name: 'Iniciar práctica' }))
    at(ms)
    fireEvent.click(screen.getByRole('button', { name: 'Finalizar' }))
  }

  it('shows the measured time, lets the user adjust the saved one and flags it', () => {
    renderScreen()
    finishAfter(47 * 60_000 + 52_000)
    expect(screen.getByTestId('saved-duration').textContent).toBe('47:52')
    expect(screen.getByText('El cronómetro midió 47:52')).toBeTruthy()
    expect(screen.queryByText('Ajustada')).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: 'Sumar 5 minutos' }))
    expect(screen.getByTestId('saved-duration').textContent).toBe('52:52')
    expect(screen.getByText('El cronómetro midió 47:52')).toBeTruthy() // measured never changes
    expect(screen.getByText('Ajustada')).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: 'Usar lo medido' }))
    expect(screen.getByTestId('saved-duration').textContent).toBe('47:52')
    expect(screen.queryByText('Ajustada')).toBeNull()
  })

  it('warns that under one minute does not count for the streak', () => {
    renderScreen()
    finishAfter(20_000)
    expect(screen.getByText(/Con menos de 1 minuto no cuenta/)).toBeTruthy()
  })

  it('mood and focus are radio groups with the six moods and five levels', () => {
    renderScreen()
    finishAfter(60_000)
    const mood = screen.getByRole('group', { name: /Cómo te sentiste/ })
    expect(
      within(mood)
        .getAllByRole('radio')
        .map((r) => r.parentElement?.textContent),
    ).toEqual(['Excelente', 'Motivado', 'Tranquilo', 'Normal', 'Frustrado', 'Cansado'])
    const focus = screen.getByRole('group', { name: /Focus/ })
    expect(within(focus).getAllByRole('radio')).toHaveLength(5)
    fireEvent.click(within(mood).getByLabelText('Motivado'))
    fireEvent.click(within(focus).getByLabelText(/4.*Buena/))
    expect(readActiveSession()).toMatchObject({ mood: 'motivated', focus: 4 })
    fireEvent.click(within(mood).getByRole('button', { name: 'Quitar' }))
    expect(readActiveSession()?.mood).toBeNull()
  })

  it('saves measured and saved seconds apart, clears the local state and goes Home with a confirmation', async () => {
    api.post.mockResolvedValue({ id: 's1' })
    renderScreen()
    fireEvent.click(screen.getByRole('button', { name: 'Iniciar práctica' }))
    fireEvent.change(screen.getByLabelText('Pieza o ejercicio'), { target: { value: 'Bach – Chacona' } })
    at(30 * 60_000 + 5_000)
    fireEvent.click(screen.getByRole('button', { name: 'Finalizar' }))
    fireEvent.click(screen.getByRole('button', { name: 'Sumar 5 minutos' }))
    fireEvent.click(screen.getByLabelText('Motivado'))
    fireEvent.change(screen.getByLabelText('Notas'), { target: { value: 'Mañana: lento' } })
    const clientId = readActiveSession()!.clientId

    fireEvent.click(screen.getByRole('button', { name: 'Guardar práctica' }))
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/?saved=2105'))

    expect(api.post).toHaveBeenCalledTimes(1)
    expect(api.post.mock.calls[0]![0]).toBe('/v1/sessions')
    expect(api.post.mock.calls[0]![1]).toMatchObject({
      client_id: clientId,
      instrument_id: VIOLIN,
      mode: 'stopwatch',
      source: 'timer',
      started_at: new Date(T0).toISOString(),
      ended_at: new Date(T0 + 30 * 60_000 + 5_000).toISOString(),
      measured_seconds: 1805,
      duration_seconds: 2105,
      title: 'Bach – Chacona',
      notes: 'Mañana: lento',
      mood: 'motivated',
    })
    expect(localStorage.getItem(ACTIVE_KEY)).toBeNull()
  })

  it('keeps everything and says why when the network fails, and the retry reuses the same client_id', async () => {
    api.post.mockRejectedValueOnce(new ApiError({ status: 0, code: 'NETWORK_ERROR', message: 'down' }))
    renderScreen()
    finishAfter(10 * 60_000)
    fireEvent.click(screen.getByRole('button', { name: 'Guardar práctica' }))
    await waitFor(() => expect(screen.getByRole('alert').textContent).toMatch(/sigue guardada en este dispositivo/))
    expect(router.replace).not.toHaveBeenCalled()
    expect(readActiveSession()?.status).toBe('finishing')

    api.post.mockResolvedValueOnce({ id: 's1' })
    fireEvent.click(screen.getByRole('button', { name: 'Guardar práctica' }))
    await waitFor(() => expect(router.replace).toHaveBeenCalled())
    expect(api.post.mock.calls[1]![1].client_id).toBe(api.post.mock.calls[0]![1].client_id)
  })

  it.each([
    [{ status: 422, code: 'SESSION_IN_FUTURE' }, /no puede terminar en el futuro/],
    [{ status: 422, code: 'INSTRUMENT_NOT_ALLOWED' }, /instrumento ya no está disponible/],
    [{ status: 401, code: 'UNAUTHORIZED' }, /sesión expiró/],
    [{ status: 500, code: 'INTERNAL_ERROR' }, /No se pudo guardar/],
  ])('explains API error %j', async (init, text) => {
    api.post.mockRejectedValueOnce(new ApiError({ ...init, message: 'x' }))
    renderScreen()
    finishAfter(60_000)
    fireEvent.click(screen.getByRole('button', { name: 'Guardar práctica' }))
    await waitFor(() => expect(screen.getByRole('alert').textContent).toMatch(text))
    expect(router.replace).not.toHaveBeenCalled()
  })

  it('a duplicate of a deleted session is not an error: nothing is left to save', async () => {
    api.post.mockRejectedValueOnce(new ApiError({ status: 409, code: 'SESSION_DUPLICATE', message: 'dup' }))
    renderScreen()
    finishAfter(60_000)
    fireEvent.click(screen.getByRole('button', { name: 'Guardar práctica' }))
    await waitFor(() => expect(router.replace).toHaveBeenCalled())
    expect(localStorage.getItem(ACTIVE_KEY)).toBeNull()
  })

  it('discarding asks first, then drops the practice without calling the API', () => {
    renderScreen()
    finishAfter(60_000)
    fireEvent.click(screen.getByRole('button', { name: 'Descartar sesión' }))
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }))
    expect(readActiveSession()).not.toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Descartar sesión' }))
    fireEvent.click(screen.getByRole('button', { name: 'Sí, descartar' }))
    expect(readActiveSession()).toBeNull()
    expect(api.post).not.toHaveBeenCalled()
    expect(screen.getByRole('button', { name: 'Iniciar práctica' })).toBeTruthy()
  })

  it('going back from the summary leaves the clock paused with the measured time', () => {
    renderScreen()
    finishAfter(4 * 60_000)
    fireEvent.click(screen.getByRole('button', { name: 'Volver a la práctica' }))
    expect(readActiveSession()?.status).toBe('paused')
    expect(screen.getByRole('timer').textContent).toBe('04:00')
  })
})

describe('english', () => {
  it('renders the practice screen in English', () => {
    renderScreen({}, en)
    expect(screen.getByRole('button', { name: 'Start practice' })).toBeTruthy()
  })
})
