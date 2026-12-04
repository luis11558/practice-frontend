// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { NextIntlClientProvider } from 'next-intl'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '@/lib/api/errors'
import en from '@/messages/en.json'
import es from '@/messages/es.json'
import { HomeScreen } from './home-screen'

const api = vi.hoisted(() => ({ get: vi.fn() }))
vi.mock('@/lib/api/browser', () => ({ createBrowserApiClient: () => api }))

const INSTRUMENT = 'a0000000-0000-4000-8000-000000000001'
const NOW = new Date('2026-12-04T20:30:00Z') // 14:30 in Mexico City

function session(id: string, over: Record<string, unknown> = {}) {
  return {
    id,
    instrument_id: INSTRUMENT,
    instrument_name: 'Violín',
    instrument_family: 'bowed_strings',
    title: null,
    started_at: '2026-12-04T18:20:00Z',
    timezone: 'America/Mexico_City',
    duration_seconds: 2520,
    mood: 'calm',
    focus_score: 4,
    ...over,
  }
}

function day(date: string, seconds: number, sessions: ReturnType<typeof session>[]) {
  return {
    date,
    sessions_count: sessions.length,
    total_seconds: seconds,
    counts_for_streak: seconds >= 60,
    sessions,
  }
}

function wire(over: Record<string, unknown> = {}) {
  const todaySession = session('s-today', { title: 'Bach – Partita II' })
  const oldSession = session('s-old', {
    started_at: '2026-12-02T01:40:00Z',
    duration_seconds: 1200,
    mood: null,
    focus_score: null,
  })
  const cells = Array.from({ length: 82 }, (_, index) => {
    const date = new Date(Date.UTC(2026, 8, 14 + index)).toISOString().slice(0, 10)
    return { date, sessions_count: 0, seconds: 0, level: 0 }
  })
  cells[81] = { date: '2026-12-04', sessions_count: 1, seconds: 2520, level: 2 }
  cells[79] = { date: '2026-12-02', sessions_count: 1, seconds: 1200, level: 1 }
  return {
    display_name: 'Ana María',
    timezone: 'America/Mexico_City',
    today: '2026-12-04',
    today_seconds: 2520,
    today_sessions: 1,
    goal_seconds: 3600,
    week_start: '2026-11-30',
    week_seconds: 3720,
    streak: {
      current: 1,
      longest: 12,
      longest_end: '2026-10-01',
      last_practice_date: '2026-12-04',
      status: 'alive_today',
      practiced_today: true,
    },
    days: [
      day('2026-11-30', 0, []),
      day('2026-12-01', 0, []),
      day('2026-12-02', 1200, [oldSession]),
      day('2026-12-03', 30, [session('s-short', { duration_seconds: 30 })]),
      day('2026-12-04', 2520, [todaySession]),
    ],
    recent: [
      { ...todaySession, local_date: '2026-12-04', measured_seconds: 1800, is_adjusted: true },
      { ...oldSession, local_date: '2026-12-01', measured_seconds: 1200, is_adjusted: false },
    ],
    heatmap: { start: '2026-09-14', end: '2026-12-04', cells },
    has_sessions: true,
    ...over,
  }
}

const emptyWire = () =>
  wire({
    streak: {
      current: 0,
      longest: 0,
      longest_end: null,
      last_practice_date: null,
      status: 'none',
      practiced_today: false,
    },
    today_seconds: 0,
    today_sessions: 0,
    goal_seconds: null,
    week_seconds: 0,
    days: ['2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04'].map((d) => day(d, 0, [])),
    recent: [],
    has_sessions: false,
  })

function renderHome(messages: Record<string, unknown> = es, locale: 'es' | 'en' = 'es') {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <NextIntlClientProvider locale={locale} messages={messages} timeZone="UTC">
        <HomeScreen />
      </NextIntlClientProvider>
    </QueryClientProvider>,
  )
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(NOW)
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

describe('loading', () => {
  it('shows an accessible skeleton and the primary CTA while the request is pending', () => {
    api.get.mockReturnValue(new Promise(() => undefined))
    renderHome()
    expect(screen.getByRole('status').getAttribute('aria-busy')).toBe('true')
    expect(screen.getByText('Cargando tu bitácora…')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Empezar a practicar' }).getAttribute('href')).toBe('/practice')
  })
})

describe('brand-new user', () => {
  it('gets an honest empty state: no sessions, no invented numbers, a way to start', async () => {
    api.get.mockResolvedValue(emptyWire())
    renderHome()
    expect(await screen.findByRole('heading', { name: 'Aún no has practicado' })).toBeTruthy()
    expect(screen.getByText('Empieza tu racha: practica 1 minuto hoy.')).toBeTruthy()
    expect(screen.queryByText('Actividad reciente')).toBeNull()
    expect(screen.queryByText('Violín')).toBeNull()
    expect(screen.getByRole('link', { name: 'Empezar a practicar' }).getAttribute('href')).toBe('/practice')
    expect(api.get).toHaveBeenCalledWith('/v1/dashboard', expect.anything())
  })
})

describe('with practice', () => {
  it('greets by first name in the user timezone and shows today, week and streak', async () => {
    api.get.mockResolvedValue(wire())
    renderHome()
    expect(await screen.findByRole('heading', { level: 1, name: 'Buenas tardes, Ana' })).toBeTruthy()
    const today = screen.getByRole('region', { name: 'Progreso de hoy' })
    expect(within(today).getByText('42 min')).toBeTruthy()
    expect(within(today).getByText('Meta de hoy: 1 h')).toBeTruthy()
    expect(within(today).getByRole('progressbar').getAttribute('aria-valuenow')).toBe('70')
    expect(within(today).getByText('1 h 02 min')).toBeTruthy()
    const streak = screen.getByRole('region', { name: 'Racha' })
    expect(within(streak).getByText('1', { selector: 'p' })).toBeTruthy()
    expect(within(streak).getByText('Récord: 12 días')).toBeTruthy()
    expect(within(streak).getByRole('progressbar').getAttribute('aria-valuetext')).toBe('1 de 12 días de tu récord')
    expect(within(streak).getByText('Hoy ya sumaste. Practica mañana para seguir.')).toBeTruthy()
  })

  it('opens the most recent practiced day inline and lets the user switch and close it', async () => {
    api.get.mockResolvedValue(wire())
    renderHome()
    const strip = await screen.findByRole('region', { name: 'Últimos 5 días' })
    const buttons = within(strip).getAllByRole('button')
    expect(buttons).toHaveLength(5)
    const todayButton = buttons[4]!
    expect(todayButton.getAttribute('aria-expanded')).toBe('true')
    expect(todayButton.getAttribute('aria-label')).toContain('Hoy: 1 sesión, 42 min')
    expect(within(strip).getByText('Bach – Partita II')).toBeTruthy()

    fireEvent.click(buttons[2]!)
    expect(buttons[2]!.getAttribute('aria-expanded')).toBe('true')
    expect(todayButton.getAttribute('aria-expanded')).toBe('false')
    expect(within(strip).queryByText('Bach – Partita II')).toBeNull()
    expect(within(strip).getByText('Violín')).toBeTruthy()

    fireEvent.click(buttons[3]!) // 30 s: practiced but below the streak threshold
    expect(within(strip).getByText('Menos de 1 minuto en total: este día no cuenta para la racha.')).toBeTruthy()

    fireEvent.click(buttons[0]!) // a day with no practice
    expect(within(strip).getByText('No registraste prácticas este día.')).toBeTruthy()

    fireEvent.click(buttons[0]!)
    expect(within(strip).getByText('Selecciona un día para ver sus sesiones.', { selector: 'p.text-sm' })).toBeTruthy()
  })

  it('lists recent sessions with instrument, time in the session zone, duration, mood and focus', async () => {
    api.get.mockResolvedValue(wire())
    renderHome()
    const recent = await screen.findByRole('region', { name: 'Actividad reciente' })
    expect(within(recent).getByRole('heading', { name: 'Hoy' })).toBeTruthy()
    expect(within(recent).getByText('12:20')).toBeTruthy() // 18:20Z in Mexico City (UTC-6)
    expect(within(recent).getByText('Bach – Partita II')).toBeTruthy()
    expect(within(recent).getByText('Tranquilo')).toBeTruthy()
    expect(within(recent).getByLabelText('Focus 4: Buena')).toBeTruthy()
    expect(within(recent).getByText('Ajustada')).toBeTruthy()
    expect(within(recent).getByRole('heading', { name: 'martes, 1 de diciembre' })).toBeTruthy() // older day keeps its date
    expect(within(recent).getByText('19:40')).toBeTruthy()
  })

  it('offers the heatmap as a table for assistive technology (only active days)', async () => {
    api.get.mockResolvedValue(wire())
    renderHome()
    const table = await screen.findByRole('table')
    expect(within(table).getByText('2 días de práctica en las últimas 12 semanas')).toBeTruthy()
    expect(within(table).getAllByRole('row')).toHaveLength(3) // header + 2 practiced days
    expect(within(table).getByRole('rowheader', { name: 'viernes, 4 de diciembre' })).toBeTruthy()
  })

  it('renders English when the locale is en', async () => {
    api.get.mockResolvedValue(wire())
    renderHome(en, 'en')
    expect(await screen.findByRole('heading', { level: 1, name: 'Good afternoon, Ana' })).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Start practicing' })).toBeTruthy()
    expect(screen.getByText('Record: 12 days')).toBeTruthy()
  })

  it('tells the user to practice today when the streak is only alive from yesterday', async () => {
    api.get.mockResolvedValue(
      wire({
        streak: {
          current: 4,
          longest: 4,
          longest_end: '2026-12-03',
          last_practice_date: '2026-12-03',
          status: 'at_risk',
          practiced_today: false,
        },
      }),
    )
    renderHome()
    expect(await screen.findByText('Practica hoy para mantener tu racha.')).toBeTruthy()
  })
})

describe('errors', () => {
  it('shows a network error with a retry that loads the data', async () => {
    api.get.mockRejectedValueOnce(new ApiError({ status: 0, code: 'NETWORK_ERROR', message: 'x' }))
    api.get.mockResolvedValueOnce(wire())
    renderHome()
    const alert = await screen.findByRole('alert')
    expect(within(alert).getByText('No pudimos cargar tu bitácora')).toBeTruthy()
    expect(within(alert).getByText(/No hay conexión con el servidor/)).toBeTruthy()
    fireEvent.click(within(alert).getByRole('button', { name: 'Reintentar' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Buenas tardes, Ana' })).toBeTruthy()
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('points to login when the session expired', async () => {
    api.get.mockRejectedValue(new ApiError({ status: 401, code: 'UNAUTHORIZED', message: 'x' }))
    renderHome()
    const alert = await screen.findByRole('alert')
    expect(within(alert).getByRole('link', { name: 'Iniciar sesión' }).getAttribute('href')).toBe('/login')
  })

  it('treats a malformed payload as an error instead of rendering garbage', async () => {
    api.get.mockResolvedValue({ ...wire(), streak: { current: 'many' } })
    renderHome()
    const alert = await screen.findByRole('alert')
    await waitFor(() => expect(within(alert).getByText(/Algo salió mal/)).toBeTruthy())
  })
})
