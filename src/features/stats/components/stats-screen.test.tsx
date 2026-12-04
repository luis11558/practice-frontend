// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { NextIntlClientProvider } from 'next-intl'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '@/lib/api/errors'
import en from '@/messages/en.json'
import es from '@/messages/es.json'
import { StatsScreen } from './stats-screen'

const api = vi.hoisted(() => ({ get: vi.fn() }))
vi.mock('@/lib/api/browser', () => ({ createBrowserApiClient: () => api }))

const VIOLIN = 'a0000000-0000-4000-8000-000000000001'
const CELLO = 'a0000000-0000-4000-8000-000000000002'

function totals(over: Record<string, unknown> = {}) {
  return {
    sessions_count: 0,
    total_seconds: 0,
    avg_session_seconds: 0,
    active_days: 0,
    avg_active_day_seconds: 0,
    avg_daily_seconds: 0,
    best_day: null,
    focus_avg: null,
    focus_count: 0,
    ...over,
  }
}
const range = (start: string, end: string, over: Record<string, unknown> = {}) => ({ ...totals(over), start, end })
const noDelta = { seconds: 0, seconds_pct: null, sessions: 0, focus_avg: null }
const comparison = (over: Record<string, unknown>) => ({
  current: range('2026-11-30', '2026-12-04', over),
  previous: range('2026-11-23', '2026-11-27', { total_seconds: 3600, sessions_count: 2 }),
  previous_full: range('2026-11-23', '2026-11-29', { total_seconds: 5400, sessions_count: 3 }),
  delta: noDelta,
})

const MOODS = ['excellent', 'motivated', 'calm', 'normal', 'frustrated', 'tired'] as const

function wire(over: Record<string, unknown> = {}) {
  const series = Array.from({ length: 30 }, (_, index) => {
    const day = new Date(Date.UTC(2026, 10, 5 + index)).toISOString().slice(0, 10)
    const active = index === 28 || index === 29
    return {
      start: day,
      sessions_count: active ? 1 : 0,
      total_seconds: active ? (index === 29 ? 2700 : 1500) : 0,
      focus_avg: active ? (index === 29 ? 4 : 3) : null,
      focus_count: active ? 1 : 0,
      moods: active ? { calm: 1 } : {},
    }
  })
  return {
    period: '30d',
    start: '2026-11-05',
    end: '2026-12-04',
    days: 30,
    granularity: 'day',
    instrument_id: null,
    timezone: 'America/Mexico_City',
    today: '2026-12-04',
    week_starts_on: 1,
    has_sessions: true,
    totals: totals({
      sessions_count: 2,
      total_seconds: 4200,
      avg_session_seconds: 2100,
      active_days: 2,
      avg_active_day_seconds: 2100,
      avg_daily_seconds: 140,
      best_day: { date: '2026-12-04', seconds: 2700 },
      focus_avg: 3.5,
      focus_count: 2,
    }),
    previous: {
      start: '2026-10-06',
      end: '2026-11-04',
      totals: totals({ sessions_count: 1, total_seconds: 2100, focus_avg: 3.0, focus_count: 1 }),
      delta: { seconds: 2100, seconds_pct: 100, sessions: 1, focus_avg: 0.5 },
    },
    calendar: {
      week: {
        ...comparison({ total_seconds: 4200, sessions_count: 2 }),
        delta: { ...noDelta, seconds: 600, seconds_pct: 16.7 },
      },
      month: comparison({ total_seconds: 4200, sessions_count: 2 }),
    },
    streak: { current: 2, longest: 12, longest_end: '2026-10-01', status: 'alive_today' },
    series,
    by_instrument: [
      { instrument_id: VIOLIN, name: 'Violín', family: 'bowed_strings', sessions_count: 1, total_seconds: 2700 },
      { instrument_id: CELLO, name: 'Violonchelo', family: 'bowed_strings', sessions_count: 1, total_seconds: 1500 },
    ],
    instruments: [
      { instrument_id: VIOLIN, name: 'Violín', family: 'bowed_strings', is_primary: true },
      { instrument_id: CELLO, name: 'Violonchelo', family: 'bowed_strings', is_primary: false },
    ],
    focus: {
      average: 3.5,
      count: 2,
      previous_average: 3.0,
      delta: 0.5,
      distribution: [1, 2, 3, 4, 5].map((score) => ({ score, count: score === 3 || score === 4 ? 1 : 0 })),
    },
    mood: {
      predominant: 'calm',
      count: 2,
      duration_sufficient: false,
      duration_min_sessions: 10,
      distribution: MOODS.map((mood) => ({ mood, count: mood === 'calm' ? 2 : 0, avg_seconds: null })),
    },
    heatmap: {
      start: '2025-12-01',
      end: '2026-12-04',
      days: [
        { date: '2026-12-03', sessions_count: 1, seconds: 1500, level: 2 },
        { date: '2026-12-04', sessions_count: 1, seconds: 2700, level: 4 },
      ],
    },
    ...over,
  }
}

const emptyWire = () =>
  wire({
    has_sessions: false,
    series: [],
    by_instrument: [],
    instruments: [],
    heatmap: { start: '2025-12-01', end: '2026-12-04', days: [] },
  })

function renderStats(messages: Record<string, unknown> = es, locale: 'es' | 'en' = 'es') {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <NextIntlClientProvider locale={locale} messages={messages} timeZone="UTC">
        <StatsScreen />
      </NextIntlClientProvider>
    </QueryClientProvider>,
  )
}

beforeEach(() => {
  api.get.mockReset()
})
afterEach(cleanup)

const lastQuery = () => (api.get.mock.calls.at(-1)?.[1] as { query: Record<string, string> }).query

describe('loading and errors', () => {
  it('shows an accessible skeleton while the request is pending', () => {
    api.get.mockReturnValue(new Promise(() => undefined))
    renderStats()
    expect(screen.getByRole('status').getAttribute('aria-busy')).toBe('true')
    expect(screen.getByText('Cargando tus estadísticas…')).toBeTruthy()
    expect(screen.getByRole('heading', { level: 1, name: 'Estadísticas' })).toBeTruthy()
  })

  it('asks for the last 30 days by default', async () => {
    api.get.mockResolvedValue(wire())
    renderStats()
    await screen.findByRole('region', { name: 'Tiempo practicado' })
    expect(api.get.mock.calls[0]?.[0]).toBe('/v1/stats')
    expect(lastQuery()).toEqual({ period: '30d' })
  })

  it('shows a retryable error, with the sign-in link on an expired session', async () => {
    api.get.mockRejectedValueOnce(new ApiError({ status: 0, code: 'NETWORK_ERROR', message: 'x' }))
    renderStats()
    const alert = await screen.findByRole('alert')
    expect(
      within(alert).getByText('No hay conexión con el servidor. Revisa tu conexión e inténtalo de nuevo.'),
    ).toBeTruthy()
    api.get.mockResolvedValueOnce(wire())
    fireEvent.click(within(alert).getByRole('button', { name: 'Reintentar' }))
    expect(await screen.findByRole('region', { name: 'Tiempo practicado' })).toBeTruthy()
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('offers sign-in when the session expired and rejects a malformed payload as an error', async () => {
    api.get.mockRejectedValueOnce(new ApiError({ status: 401, code: 'UNAUTHORIZED', message: 'x' }))
    renderStats()
    expect((await screen.findByRole('link', { name: 'Iniciar sesión' })).getAttribute('href')).toBe('/login')
    cleanup()
    api.get.mockResolvedValueOnce({ totals: 'nope' })
    renderStats()
    expect(await screen.findByRole('alert')).toBeTruthy()
  })
})

describe('brand-new user', () => {
  it('gets an honest empty state: no numbers, no charts, a way to start', async () => {
    api.get.mockResolvedValue(emptyWire())
    renderStats()
    expect(await screen.findByRole('heading', { name: 'Aún no hay estadísticas' })).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Empezar a practicar' }).getAttribute('href')).toBe('/practice')
    expect(screen.queryByRole('region', { name: 'Tiempo practicado' })).toBeNull()
    expect(screen.queryByRole('group', { name: 'Período' })).toBeNull()
    expect(screen.queryByText('Horas totales')).toBeNull()
  })
})

describe('with practice', () => {
  it('shows the five KPI cards with deltas against the previous period', async () => {
    api.get.mockResolvedValue(wire())
    renderStats()
    await screen.findByRole('region', { name: 'Tiempo practicado' })
    const kpis = screen.getAllByRole('definition').map((node) => node.textContent ?? '')
    expect(kpis).toHaveLength(5)
    expect(kpis[0]).toContain('1 h 10 min')
    expect(kpis[0]).toContain('+100% frente al período anterior')
    expect(kpis[1]).toContain('2')
    expect(kpis[1]).toContain('+1 frente al período anterior')
    expect(kpis[2]).toContain('35 min')
    expect(kpis[3]).toContain('2 días')
    expect(kpis[3]).toContain('Hoy ya sumaste. Practica mañana para seguir.')
    expect(kpis[4]).toContain('12 días')
    expect(kpis[4]).toContain('Terminó el')
    expect(screen.getByText('Datos al viernes, 4 de diciembre · zona horaria America/Mexico_City')).toBeTruthy()
    expect(screen.getByText(/^Del /)).toBeTruthy()
  })

  it('renders in English too', async () => {
    api.get.mockResolvedValue(wire())
    renderStats(en, 'en')
    expect(await screen.findByRole('region', { name: 'Time practiced' })).toBeTruthy()
    expect(screen.getByRole('heading', { level: 1, name: 'Statistics' })).toBeTruthy()
    expect(screen.getByText('Total hours')).toBeTruthy()
    expect(screen.getByRole('group', { name: 'Period' })).toBeTruthy()
    expect(screen.getAllByText('+100% vs. previous period').length).toBeGreaterThan(0)
  })

  it('changing the period asks the server again and keeps the numbers on screen meanwhile', async () => {
    api.get.mockResolvedValue(wire())
    renderStats()
    await screen.findByRole('region', { name: 'Tiempo practicado' })
    let resolve: (value: unknown) => void = () => undefined
    api.get.mockReturnValueOnce(new Promise((r) => (resolve = r)))
    const group = screen.getByRole('group', { name: 'Período' })
    expect(within(group).getByRole('button', { name: '30 días' }).getAttribute('aria-pressed')).toBe('true')
    fireEvent.click(within(group).getByRole('button', { name: '1 año' }))
    await waitFor(() => expect(lastQuery()).toEqual({ period: '1y' }))
    expect(screen.getByRole('region', { name: 'Tiempo practicado' })).toBeTruthy() // no skeleton flash
    resolve(wire({ period: '1y', granularity: 'week' }))
    await waitFor(() =>
      expect(within(group).getByRole('button', { name: '1 año' }).getAttribute('aria-pressed')).toBe('true'),
    )
  })

  it('applies a custom range only when it is valid', async () => {
    api.get.mockResolvedValue(wire())
    renderStats()
    await screen.findByRole('region', { name: 'Tiempo practicado' })
    fireEvent.click(screen.getByRole('button', { name: 'Personalizado' }))
    const calls = api.get.mock.calls.length
    fireEvent.click(screen.getByRole('button', { name: 'Aplicar' }))
    expect((await screen.findByRole('alert')).textContent).toBe('Elige la fecha de inicio y la de fin.')
    fireEvent.change(screen.getByLabelText('Desde'), { target: { value: '2026-03-02' } })
    fireEvent.change(screen.getByLabelText('Hasta'), { target: { value: '2026-03-01' } })
    fireEvent.click(screen.getByRole('button', { name: 'Aplicar' }))
    expect(screen.getByRole('alert').textContent).toBe('La fecha de inicio no puede ser posterior a la de fin.')
    expect(api.get).toHaveBeenCalledTimes(calls)
    fireEvent.change(screen.getByLabelText('Desde'), { target: { value: '2026-03-01' } })
    fireEvent.change(screen.getByLabelText('Hasta'), { target: { value: '2026-03-31' } })
    fireEvent.click(screen.getByRole('button', { name: 'Aplicar' }))
    await waitFor(() => expect(lastQuery()).toEqual({ period: 'custom', from: '2026-03-01', to: '2026-03-31' }))
  })

  it('filters by instrument and hides the redundant per-instrument card while filtered', async () => {
    api.get.mockResolvedValue(wire())
    renderStats()
    await screen.findByRole('region', { name: 'Sesiones por instrumento' })
    const group = screen.getByRole('group', { name: 'Instrumento' })
    expect(within(group).getByRole('button', { name: 'Todos' }).getAttribute('aria-pressed')).toBe('true')
    api.get.mockResolvedValue(wire({ instrument_id: CELLO, by_instrument: [] }))
    fireEvent.click(within(group).getByRole('button', { name: 'Violonchelo' }))
    await waitFor(() => expect(lastQuery()).toEqual({ period: '30d', instrument_id: CELLO }))
    await waitFor(() => expect(screen.queryByRole('region', { name: 'Sesiones por instrumento' })).toBeNull())
  })

  it('lists sessions per instrument with time and count', async () => {
    api.get.mockResolvedValue(wire())
    renderStats()
    const card = await screen.findByRole('region', { name: 'Sesiones por instrumento' })
    expect(within(card).getByText('Violín')).toBeTruthy()
    expect(within(card).getByText('45 min · 1 sesión')).toBeTruthy()
    expect(within(card).getByText('25 min · 1 sesión')).toBeTruthy()
  })
})

describe('time chart', () => {
  it('reads out a bar on click and moves with the arrow keys; the roving stop starts on the latest bar', async () => {
    api.get.mockResolvedValue(wire())
    renderStats()
    const card = await screen.findByRole('region', { name: 'Tiempo practicado' })
    expect(within(card).getByText('Selecciona una barra para ver el detalle.')).toBeTruthy()
    const bars = within(card)
      .getAllByRole('button', { pressed: false })
      .filter((b) => b.getAttribute('aria-label')?.includes('·'))
    expect(bars).toHaveLength(30)
    expect(bars.filter((b) => b.tabIndex === 0)).toEqual([bars[29]])
    fireEvent.click(bars[29]!)
    expect(within(card).getByText(/45 min · 1 sesión$/)).toBeTruthy()
    fireEvent.keyDown(bars[29]!, { key: 'ArrowLeft' })
    expect(bars[28]!.tabIndex).toBe(0)
    expect(bars[28]!.getAttribute('aria-pressed')).toBe('true')
    expect(within(card).getByText(/25 min · 1 sesión$/)).toBeTruthy()
  })

  it('has a table alternative with every point', async () => {
    api.get.mockResolvedValue(wire())
    renderStats()
    const card = await screen.findByRole('region', { name: 'Tiempo practicado' })
    fireEvent.click(within(card).getByRole('button', { name: 'Ver como tabla' }))
    const table = within(card).getByRole('table')
    expect(within(table).getAllByRole('row')).toHaveLength(31)
    expect(within(table).getByText('45 min')).toBeTruthy()
    fireEvent.click(within(card).getByRole('button', { name: 'Ver gráfico' }))
    expect(within(card).queryByRole('table')).toBeNull()
  })

  it('says so when the period has no practice (instead of an empty chart)', async () => {
    api.get.mockResolvedValue(
      wire({
        totals: totals(),
        previous: null,
        series: wire().series.map((p) => ({ ...p, sessions_count: 0, total_seconds: 0, moods: {} })),
      }),
    )
    renderStats()
    const card = await screen.findByRole('region', { name: 'Tiempo practicado' })
    expect(within(card).getByText('No hay prácticas en este período.')).toBeTruthy()
  })

  it('shows averages, best day and no delta when there is no previous period (all time)', async () => {
    api.get.mockResolvedValue(wire({ period: 'all', previous: null }))
    renderStats()
    const card = await screen.findByRole('region', { name: 'Tiempo practicado' })
    expect(within(card).getByText('Promedio 2 min al día')).toBeTruthy()
    expect(within(card).getByText(/Mejor día: .* \(45 min\)/)).toBeTruthy()
    expect(within(card).queryByText(/frente al período anterior/)).toBeNull()
    expect(screen.getAllByRole('definition')[0]?.textContent).toContain('Todo el historial')
  })
})

describe('activity map', () => {
  it('lists every day of the year as a labelled button with a single tab stop on the latest day', async () => {
    api.get.mockResolvedValue(wire())
    renderStats()
    const card = await screen.findByRole('region', { name: /Mapa de actividad/ })
    const group = within(card).getByRole('group', { name: 'Días de práctica del último año' })
    const cells = within(group).getAllByRole('button')
    expect(cells).toHaveLength(369)
    expect(cells.filter((c) => c.tabIndex === 0)).toEqual([cells[368]])
    expect(cells[368]?.getAttribute('aria-label')).toBe('viernes, 4 de diciembre: 1 sesión, 45 min')
    expect(cells[0]?.getAttribute('aria-label')).toMatch(/sin práctica$/)
  })

  it('reads out date, sessions and time, and moves a week or a day with the arrows', async () => {
    api.get.mockResolvedValue(wire())
    renderStats()
    const card = await screen.findByRole('region', { name: /Mapa de actividad/ })
    const cells = within(within(card).getByRole('group', { name: 'Días de práctica del último año' })).getAllByRole(
      'button',
    )
    expect(
      within(card).getByText('Selecciona un día para ver su fecha, sus sesiones y el tiempo practicado.'),
    ).toBeTruthy()
    fireEvent.click(cells[367]!)
    expect(within(card).getByText('jueves, 3 de diciembre: 1 sesión, 25 min')).toBeTruthy()
    fireEvent.keyDown(cells[367]!, { key: 'ArrowDown' })
    expect(cells[368]!.tabIndex).toBe(0)
    expect(within(card).getByText('viernes, 4 de diciembre: 1 sesión, 45 min')).toBeTruthy()
    fireEvent.keyDown(cells[368]!, { key: 'ArrowLeft' })
    expect(cells[361]!.tabIndex).toBe(0)
  })

  it('has a table alternative that lists only the days with practice, newest first', async () => {
    api.get.mockResolvedValue(wire())
    renderStats()
    const card = await screen.findByRole('region', { name: /Mapa de actividad/ })
    fireEvent.click(within(card).getByRole('button', { name: 'Ver como tabla' }))
    const rows = within(within(card).getByRole('table')).getAllByRole('row')
    expect(rows).toHaveLength(3)
    expect(rows[1]?.textContent).toContain('viernes, 4 de diciembre')
    expect(rows[2]?.textContent).toContain('jueves, 3 de diciembre')
  })
})

describe('comparisons', () => {
  it('compares the week and the month with the same elapsed days of the previous one', async () => {
    api.get.mockResolvedValue(wire())
    renderStats()
    const card = await screen.findByRole('region', { name: 'Comparaciones' })
    expect(within(card).getByText('Esta semana')).toBeTruthy()
    expect(within(card).getByText('Semana anterior')).toBeTruthy()
    expect(within(card).getByText('Este mes')).toBeTruthy()
    expect(within(card).getByText('+16,7% frente a los mismos días')).toBeTruthy()
    expect(within(card).getAllByText('Completo: 1 h 30 min')).toHaveLength(2)
    expect(within(card).getAllByText('Sin práctica en el período anterior para comparar.')).toHaveLength(1)
  })
})

describe('focus', () => {
  it('shows the average, the distribution of levels and the change against the previous period', async () => {
    api.get.mockResolvedValue(wire())
    renderStats()
    const card = await screen.findByRole('region', { name: 'Focus' })
    expect(within(card).getByText('3,5')).toBeTruthy()
    expect(within(card).getByText('+0,5')).toBeTruthy()
    const rows = within(card).getAllByRole('listitem')
    expect(rows).toHaveLength(5)
    expect(rows[0]?.textContent).toContain('5 · Excelente')
    expect(rows[1]?.textContent).toContain('4 · Buena')
    expect(rows[1]?.textContent).toContain('1 · 50%')
    expect(within(card).getByRole('img', { name: 'Evolución del focus promedio: de 3,0 a 4,0' })).toBeTruthy()
  })

  it('has an honest empty state', async () => {
    api.get.mockResolvedValue(
      wire({
        focus: {
          average: null,
          count: 0,
          previous_average: null,
          delta: null,
          distribution: [1, 2, 3, 4, 5].map((score) => ({ score, count: 0 })),
        },
      }),
    )
    renderStats()
    const card = await screen.findByRole('region', { name: 'Focus' })
    expect(within(card).getByText('Aún no registraste focus en este período.')).toBeTruthy()
    expect(within(card).queryByRole('list')).toBeNull()
  })
})

describe('mood', () => {
  it('shows the predominant mood and the distribution, never relying on colour alone', async () => {
    api.get.mockResolvedValue(wire())
    renderStats()
    const card = await screen.findByRole('region', { name: 'Mood' })
    expect(within(card).getByText('Predomina: Tranquilo')).toBeTruthy()
    const items = within(card).getAllByRole('listitem')
    expect(items).toHaveLength(6)
    expect(items.find((item) => item.textContent?.includes('Tranquilo'))?.textContent).toContain('2 · 100%')
  })

  it('withholds mood vs duration below the threshold and says how close the user is', async () => {
    api.get.mockResolvedValue(wire())
    renderStats()
    const card = await screen.findByRole('region', { name: 'Mood' })
    expect(within(card).getByText('Esta relación aparece con al menos 10 sesiones con mood. Llevas 2.')).toBeTruthy()
    expect(within(card).queryByText(/practicas en promedio/)).toBeNull()
  })

  it('shows mood vs duration once there is enough data', async () => {
    const mood = {
      predominant: 'calm',
      count: 12,
      duration_sufficient: true,
      duration_min_sessions: 10,
      distribution: MOODS.map((m) => ({
        mood: m,
        count: m === 'calm' ? 8 : m === 'tired' ? 4 : 0,
        avg_seconds: m === 'calm' ? 2040 : m === 'tired' ? 960 : null,
      })),
    }
    api.get.mockResolvedValue(wire({ mood }))
    renderStats()
    const card = await screen.findByRole('region', { name: 'Mood' })
    expect(within(card).getByText('Con mood Tranquilo practicas en promedio 34 min.')).toBeTruthy()
    expect(within(card).getByText('Con mood Cansado practicas en promedio 16 min.')).toBeTruthy()
  })

  it('has an honest empty state', async () => {
    api.get.mockResolvedValue(
      wire({
        mood: {
          predominant: null,
          count: 0,
          duration_sufficient: false,
          duration_min_sessions: 10,
          distribution: MOODS.map((m) => ({ mood: m, count: 0, avg_seconds: null })),
        },
      }),
    )
    renderStats()
    const card = await screen.findByRole('region', { name: 'Mood' })
    expect(within(card).getByText('Aún no registraste tu estado de ánimo en este período.')).toBeTruthy()
  })
})
