// @vitest-environment jsdom
import 'fake-indexeddb/auto'
import { dehydrate, onlineManager, QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { persistQueryClient } from '@tanstack/react-query-persist-client'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import { NextIntlClientProvider } from 'next-intl'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '@/lib/api/errors'
import type { PracticeDb } from '@/lib/offline/db'
import {
  createDexiePersister,
  QUERY_CACHE_MAX_AGE_MS,
  QUERY_CACHE_VERSION,
  shouldPersistQuery,
} from '@/lib/offline/query-persist'
import { freshDb, USER_A, USER_B } from '@/lib/offline/testing'
import { queryKeys } from '@/lib/query/keys'
import es from '@/messages/es.json'
import { HomeScreen } from '@/features/home/components/home-screen'

const api = vi.hoisted(() => ({ get: vi.fn() }))
vi.mock('@/lib/api/browser', () => ({ createBrowserApiClient: () => api }))

const emptyDashboard = {
  display_name: 'Ana María',
  timezone: 'America/Mexico_City',
  today: '2026-12-04',
  today_seconds: 0,
  today_sessions: 0,
  goal_seconds: null,
  week_start: '2026-11-30',
  week_seconds: 0,
  streak: {
    current: 0,
    longest: 0,
    longest_end: null,
    last_practice_date: null,
    status: 'none',
    practiced_today: false,
  },
  days: ['2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04'].map((date) => ({
    date,
    sessions_count: 0,
    total_seconds: 0,
    counts_for_streak: false,
    sessions: [],
  })),
  recent: [],
  heatmap: { start: '2026-09-14', end: '2026-12-04', cells: [] },
  has_sessions: false,
}

let db: PracticeDb
beforeEach(async () => {
  db = await freshDb()
  api.get.mockReset()
})
afterEach(() => {
  cleanup()
  onlineManager.setOnline(true)
  Object.defineProperty(navigator, 'onLine', { value: true, configurable: true })
})

const persistOptions = (userId: string) => ({
  persister: createDexiePersister(db, userId),
  maxAge: QUERY_CACHE_MAX_AGE_MS,
  buster: QUERY_CACHE_VERSION,
  dehydrateOptions: { shouldDehydrateQuery: shouldPersistQuery },
})

async function persistDashboardOnline(userId: string, timestamp = Date.now()) {
  const client = new QueryClient({ defaultOptions: { queries: { gcTime: QUERY_CACHE_MAX_AGE_MS } } })
  client.setQueryData(queryKeys.dashboard, { marker: 'online copy' })
  client.setQueryData(['friends'], [{ nickname: 'someone-else' }]) // other people's data: must not be persisted
  await createDexiePersister(db, userId).persistClient({
    timestamp,
    buster: QUERY_CACHE_VERSION,
    clientState: dehydrate(client, { shouldDehydrateQuery: shouldPersistQuery }),
  })
}

describe('read-model cache', () => {
  it('a user’s dashboard comes back from the device without a network, and friends never do', async () => {
    await persistDashboardOnline(USER_A)
    const next = new QueryClient()
    const [, restored] = persistQueryClient({ queryClient: next, ...persistOptions(USER_A) })
    await restored
    expect(next.getQueryData(queryKeys.dashboard)).toEqual({ marker: 'online copy' })
    expect(next.getQueryData(['friends'])).toBeUndefined()
  })

  it('never mixes users: another account restores nothing from the same device', async () => {
    await persistDashboardOnline(USER_A)
    const other = new QueryClient()
    const [, restored] = persistQueryClient({ queryClient: other, ...persistOptions(USER_B) })
    await restored
    expect(other.getQueryData(queryKeys.dashboard)).toBeUndefined()
  })

  it('a cache from another app version (buster) or older than a week is ignored', async () => {
    await persistDashboardOnline(USER_A, Date.now() - QUERY_CACHE_MAX_AGE_MS - 60_000)
    const expired = new QueryClient()
    const [, restoredOld] = persistQueryClient({ queryClient: expired, ...persistOptions(USER_A) })
    await restoredOld
    expect(expired.getQueryData(queryKeys.dashboard)).toBeUndefined()

    await persistDashboardOnline(USER_A)
    const wrongVersion = new QueryClient()
    const [, restoredA] = persistQueryClient({
      queryClient: wrongVersion,
      ...persistOptions(USER_A),
      buster: 'v-other',
    })
    await restoredA
    expect(wrongVersion.getQueryData(queryKeys.dashboard)).toBeUndefined()
  })
})

function renderHome(client: QueryClient) {
  return render(
    <NextIntlClientProvider locale="es" messages={es} timeZone="UTC">
      <QueryClientProvider client={client}>
        <HomeScreen />
      </QueryClientProvider>
    </NextIntlClientProvider>,
  )
}

describe('Home offline', () => {
  it('shows the last saved dashboard with its date, without calling the API, and the greeting from the saved data', async () => {
    const online = new QueryClient({ defaultOptions: { queries: { gcTime: QUERY_CACHE_MAX_AGE_MS } } })
    api.get.mockResolvedValue(emptyDashboard)
    const first = renderHome(online)
    await waitFor(() => expect(screen.getByRole('heading', { level: 1 }).textContent).toMatch(/Ana/))
    // the app persists the cache of the signed-in user
    await createDexiePersister(db, USER_A).persistClient({
      timestamp: Date.now(),
      buster: QUERY_CACHE_VERSION,
      clientState: dehydrate(online, { shouldDehydrateQuery: shouldPersistQuery }),
    })
    first.unmount()

    // later, with no connection: a brand-new client restores it
    api.get.mockReset().mockRejectedValue(new ApiError({ status: 0, code: 'NETWORK_ERROR', message: 'offline' }))
    Object.defineProperty(navigator, 'onLine', { value: false, configurable: true })
    onlineManager.setOnline(false)
    const offline = new QueryClient({ defaultOptions: { queries: { gcTime: QUERY_CACHE_MAX_AGE_MS } } })
    const [, restored] = persistQueryClient({ queryClient: offline, ...persistOptions(USER_A) })
    await restored
    renderHome(offline)

    await waitFor(() => expect(screen.getByRole('heading', { level: 1 }).textContent).toMatch(/Ana/))
    expect(screen.getByRole('note').textContent).toMatch(/^Datos de /)
    expect(api.get).not.toHaveBeenCalled() // paused: nothing hits the network
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('with no saved data and no connection it says so honestly (no endless skeleton, no fake numbers)', async () => {
    Object.defineProperty(navigator, 'onLine', { value: false, configurable: true })
    onlineManager.setOnline(false)
    renderHome(new QueryClient())
    await waitFor(() => expect(screen.getByRole('status').textContent).toMatch(/No disponible sin conexión/))
    expect(screen.queryByRole('note')).toBeNull()
  })

  it('PRESERVE: online it behaves as before (fetches, shows the data, no offline note)', async () => {
    api.get.mockResolvedValue(emptyDashboard)
    renderHome(new QueryClient())
    await waitFor(() => expect(screen.getByRole('heading', { level: 1 }).textContent).toMatch(/Ana/))
    expect(screen.queryByRole('note')).toBeNull()
    expect(api.get).toHaveBeenCalledWith('/v1/dashboard', expect.anything())
  })

  it('PRESERVE: an error with no data still shows the retryable error', async () => {
    api.get.mockRejectedValue(new ApiError({ status: 500, code: 'INTERNAL', message: 'x' }))
    renderHome(new QueryClient({ defaultOptions: { queries: { retry: false } } }))
    await waitFor(() => expect(screen.getByRole('alert')).toBeTruthy())
  })
})
