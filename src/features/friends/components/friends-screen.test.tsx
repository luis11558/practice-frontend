// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { NextIntlClientProvider } from 'next-intl'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '@/lib/api/errors'
import en from '@/messages/en.json'
import es from '@/messages/es.json'
import { FriendsScreen } from './friends-screen'

const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), delete: vi.fn() }))
vi.mock('@/lib/api/browser', () => ({ createBrowserApiClient: () => api }))
vi.mock('@/lib/env', () => ({ getPublicEnv: () => ({ NEXT_PUBLIC_SUPABASE_URL: 'http://supabase.test' }) }))

function friend(over: Record<string, unknown> = {}) {
  return {
    nickname: 'ana.cello',
    display_name: 'Ana Gómez',
    avatar_path: null,
    primary_instrument: 'Violonchelo',
    friends_since: '2026-11-01T10:00:00Z',
    stats_visible: true,
    current_streak: 12,
    recent_seconds: 24000,
    recent_sessions: 5,
    ...over,
  }
}
const incoming = {
  id: 'r-in',
  nickname: 'camilo.drums',
  display_name: null,
  avatar_path: null,
  created_at: '2026-12-03T10:00:00Z',
}
const outgoing = {
  id: 'r-out',
  nickname: 'dani.flauta',
  display_name: 'Dani',
  avatar_path: 'u1/avatar.png',
  created_at: '2026-12-02T10:00:00Z',
}

type Data = { friends: unknown[] | Error; incoming: unknown[]; outgoing: unknown[]; search: unknown[] }
let data: Data

function mockApi() {
  api.get.mockImplementation(async (path: string, options?: { query?: Record<string, unknown> }) => {
    if (path === '/v1/friends') {
      if (data.friends instanceof Error) throw data.friends
      return data.friends
    }
    if (path === '/v1/friend-requests') return options?.query?.box === 'incoming' ? data.incoming : data.outgoing
    if (path === '/v1/users/search') return data.search
    throw new Error(`unexpected GET ${path}`)
  })
  api.post.mockResolvedValue(undefined)
  api.delete.mockResolvedValue(undefined)
}

function renderScreen(locale: 'es' | 'en' = 'es') {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <NextIntlClientProvider locale={locale} messages={locale === 'es' ? es : en} timeZone="UTC">
      <QueryClientProvider client={client}>
        <FriendsScreen />
      </QueryClientProvider>
    </NextIntlClientProvider>,
  )
}

beforeEach(() => {
  data = { friends: [friend()], incoming: [incoming], outgoing: [outgoing], search: [] }
  mockApi()
})
afterEach(() => cleanup())

describe('FriendsScreen · lists', () => {
  it('shows a skeleton, then each friend with photo link, instrument, streak and 7-day time', async () => {
    renderScreen()
    expect(screen.getByRole('status', { name: /cargando/i })).toBeTruthy()
    const card = await screen.findByRole('link', { name: /ana\.cello/i })
    expect(card.getAttribute('href')).toBe('/u/ana.cello')
    expect(within(card).getByText('Violonchelo', { exact: false })).toBeTruthy()
    expect(within(card).getByText('12')).toBeTruthy()
    expect(within(card).getByText(/6 h 40 min/)).toBeTruthy()
    expect(screen.getByText(/1 amigo · 1 solicitud nueva/)).toBeTruthy()
    expect(document.body.textContent).not.toMatch(/demo|lorem/i)
  })

  it('shows a hidden-stats pill instead of fake zeros', async () => {
    data.friends = [friend({ stats_visible: false, current_streak: null, recent_seconds: null, recent_sessions: null })]
    renderScreen()
    const card = await screen.findByRole('link', { name: /ana\.cello/i })
    expect(within(card).getByText('Estadísticas privadas')).toBeTruthy()
    expect(within(card).queryByText('0 min')).toBeNull()
  })

  it('shows "no streak" for a visible zero, and no name/instrument when the profile is private', async () => {
    data.friends = [
      friend({
        nickname: 'valen',
        display_name: null,
        primary_instrument: null,
        current_streak: 0,
        recent_seconds: 2700,
      }),
    ]
    renderScreen()
    const card = await screen.findByRole('link', { name: /valen/i })
    expect(within(card).getByText('Sin racha')).toBeTruthy()
    expect(within(card).getByText(/45 min/)).toBeTruthy()
  })

  it('lists incoming and outgoing requests with the right actions', async () => {
    renderScreen()
    expect(await screen.findByText('@camilo.drums')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Aceptar a @camilo.drums' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Rechazar a @camilo.drums' })).toBeTruthy()
    expect(screen.getByText('@dani.flauta')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Cancelar solicitud a @dani.flauta' })).toBeTruthy()
    const img = document.querySelector('img')
    expect(img?.getAttribute('src')).toBe('http://supabase.test/storage/v1/object/public/avatars/u1/avatar.png')
  })

  it('has honest empty states', async () => {
    data = { friends: [], incoming: [], outgoing: [], search: [] }
    renderScreen()
    expect(await screen.findByText('Todavía no tienes amigos')).toBeTruthy()
    expect(screen.getByText('No tienes solicitudes pendientes.')).toBeTruthy()
    expect(screen.getByText('No has enviado solicitudes pendientes.')).toBeTruthy()
    expect(screen.getByText(/sin solicitudes nuevas/)).toBeTruthy()
  })

  it('shows a retryable error when the friends cannot load', async () => {
    data.friends = new ApiError({ status: 0, code: 'NETWORK_ERROR', message: 'x' })
    renderScreen()
    const alert = await screen.findByRole('alert')
    expect(alert.textContent).toMatch(/conexión/i)
    data.friends = [friend()]
    fireEvent.click(within(alert).getByRole('button', { name: 'Reintentar' }))
    expect(await screen.findByRole('link', { name: /ana\.cello/i })).toBeTruthy()
  })

  it('renders in English too', async () => {
    renderScreen('en')
    expect(await screen.findByText('Your friends')).toBeTruthy()
    expect(await screen.findByRole('button', { name: 'Accept @camilo.drums' })).toBeTruthy()
  })
})

describe('FriendsScreen · requests', () => {
  it('accepts: removes the row at once, calls the API, refetches the friends', async () => {
    api.post.mockImplementation(async () => {
      data.incoming = []
      data.friends = [friend(), friend({ nickname: 'camilo.drums', display_name: null })]
    })
    renderScreen()
    fireEvent.click(await screen.findByRole('button', { name: 'Aceptar a @camilo.drums' }))
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Aceptar a @camilo.drums' })).toBeNull())
    expect(api.post).toHaveBeenCalledWith('/v1/friend-requests/r-in/accept')
    await waitFor(() => expect(api.get.mock.calls.filter((c) => c[0] === '/v1/friends').length).toBeGreaterThan(1))
    expect(await screen.findByRole('link', { name: /camilo\.drums/i })).toBeTruthy()
  })

  it('declines and cancels', async () => {
    renderScreen()
    fireEvent.click(await screen.findByRole('button', { name: 'Rechazar a @camilo.drums' }))
    await waitFor(() => expect(api.post).toHaveBeenCalledWith('/v1/friend-requests/r-in/decline'))
    fireEvent.click(await screen.findByRole('button', { name: 'Cancelar solicitud a @dani.flauta' }))
    await waitFor(() => expect(api.post).toHaveBeenCalledWith('/v1/friend-requests/r-out/cancel'))
  })

  it('rolls back and explains when accepting fails', async () => {
    api.post.mockRejectedValue(new ApiError({ status: 429, code: 'RATE_LIMITED', message: 'x' }))
    renderScreen()
    fireEvent.click(await screen.findByRole('button', { name: 'Aceptar a @camilo.drums' }))
    expect((await screen.findByRole('alert')).textContent).toMatch(/demasiadas/i)
    expect(await screen.findByText('@camilo.drums')).toBeTruthy()
  })

  it('refetches when the request was already handled elsewhere', async () => {
    api.post.mockImplementation(async () => {
      data.incoming = []
      throw new ApiError({ status: 409, code: 'REQUEST_NOT_PENDING', message: 'x' })
    })
    renderScreen()
    fireEvent.click(await screen.findByRole('button', { name: 'Aceptar a @camilo.drums' }))
    expect((await screen.findByRole('alert')).textContent).toMatch(/ya no está pendiente/i)
    await waitFor(() => expect(screen.queryByText('@camilo.drums')).toBeNull())
  })
})

describe('FriendsScreen · search', () => {
  const box = () => screen.getByRole('searchbox', { name: 'Buscar por nickname' })

  it('does not call the API below 3 characters, and explains', async () => {
    renderScreen()
    await screen.findByRole('link', { name: /ana\.cello/i })
    fireEvent.change(box(), { target: { value: 'an' } })
    await new Promise((resolve) => setTimeout(resolve, 450))
    expect(api.get.mock.calls.some((c) => c[0] === '/v1/users/search')).toBe(false)
    expect(screen.getByText(/al menos 3 caracteres/i)).toBeTruthy()
  })

  it('debounces, then shows the right action per relationship', async () => {
    data.search = [
      {
        nickname: 'ana.trompeta',
        display_name: 'Ana T',
        avatar_path: null,
        primary_instrument: 'Trompeta',
        relationship: 'none',
        request_id: null,
      },
      {
        nickname: 'ana.cello',
        display_name: null,
        avatar_path: null,
        primary_instrument: null,
        relationship: 'friend',
        request_id: null,
      },
      {
        nickname: 'anabel',
        display_name: null,
        avatar_path: null,
        primary_instrument: null,
        relationship: 'outgoing',
        request_id: 'r-x',
      },
      {
        nickname: 'anaya',
        display_name: null,
        avatar_path: null,
        primary_instrument: null,
        relationship: 'incoming',
        request_id: 'r-y',
      },
    ]
    renderScreen()
    await screen.findByRole('link', { name: /ana\.cello/i })
    fireEvent.change(box(), { target: { value: 'AN' } })
    fireEvent.change(box(), { target: { value: ' @ANA' } })
    const results = await screen.findByRole('region', { name: /Resultados para «ana»/ }, { timeout: 2000 })
    expect(api.get.mock.calls.filter((c) => c[0] === '/v1/users/search')).toEqual([
      ['/v1/users/search', { query: { q: 'ana', limit: 10 }, signal: expect.anything() }],
    ])
    expect(await within(results).findByRole('button', { name: 'Enviar solicitud a @ana.trompeta' })).toBeTruthy()
    expect(within(results).getByText('Ya son amigos')).toBeTruthy()
    expect(within(results).getByText('Solicitud enviada')).toBeTruthy()
    expect(within(results).getByRole('button', { name: 'Aceptar a @anaya' })).toBeTruthy()
  })

  it('sends a request optimistically and rolls back on failure', async () => {
    data.search = [
      {
        nickname: 'ana.trompeta',
        display_name: null,
        avatar_path: null,
        primary_instrument: null,
        relationship: 'none',
        request_id: null,
      },
    ]
    api.post.mockRejectedValue(new ApiError({ status: 409, code: 'REQUEST_COOLDOWN', message: 'x' }))
    renderScreen()
    await screen.findByRole('link', { name: /ana\.cello/i })
    fireEvent.change(box(), { target: { value: 'ana' } })
    const send = await screen.findByRole('button', { name: 'Enviar solicitud a @ana.trompeta' }, { timeout: 2000 })
    fireEvent.click(send)
    await waitFor(() => expect(api.post).toHaveBeenCalledWith('/v1/friend-requests', { nickname: 'ana.trompeta' }))
    const alerts = await screen.findAllByRole('alert')
    expect(alerts.some((a) => /todavía/i.test(a.textContent ?? ''))).toBe(true)
    expect(await screen.findByRole('button', { name: 'Enviar solicitud a @ana.trompeta' })).toBeTruthy()
  })

  it('says so when nobody matches', async () => {
    data.search = []
    renderScreen()
    await screen.findByRole('link', { name: /ana\.cello/i })
    fireEvent.change(box(), { target: { value: 'zzz' } })
    expect(await screen.findByText(/No encontramos a nadie/, {}, { timeout: 2000 })).toBeTruthy()
  })
})

describe('FriendsScreen · remove a friend', () => {
  it('asks first, traps focus in the dialog, returns it on Escape, and removes on confirm', async () => {
    api.delete.mockImplementation(async () => {
      data.friends = []
    })
    renderScreen()
    const trigger = await screen.findByRole('button', { name: 'Quitar a @ana.cello' })
    fireEvent.click(trigger)
    const dialog = await screen.findByRole('alertdialog')
    expect(within(dialog).getByText(/¿Quitar a @ana\.cello\?/)).toBeTruthy()
    expect(dialog.contains(document.activeElement)).toBe(true)
    expect(api.delete).not.toHaveBeenCalled()

    fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' })
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
    expect(document.activeElement).toBe(trigger)
    expect(api.delete).not.toHaveBeenCalled()

    fireEvent.click(trigger)
    fireEvent.click(await screen.findByRole('button', { name: 'Quitar amigo' }))
    await waitFor(() => expect(api.delete).toHaveBeenCalledWith('/v1/friends/ana.cello'))
    await waitFor(() => expect(screen.queryByRole('link', { name: /ana\.cello/i })).toBeNull())
  })

  it('brings the friend back and explains when removing fails', async () => {
    api.delete.mockRejectedValue(new ApiError({ status: 500, code: 'INTERNAL_ERROR', message: 'x' }))
    renderScreen()
    fireEvent.click(await screen.findByRole('button', { name: 'Quitar a @ana.cello' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Quitar amigo' }))
    expect((await screen.findByRole('alert')).textContent).toMatch(/algo salió mal/i)
    expect(await screen.findByRole('link', { name: /ana\.cello/i })).toBeTruthy()
  })
})
