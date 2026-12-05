// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { NextIntlClientProvider } from 'next-intl'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { OfflineContext, type OfflineContextValue } from '@/features/offline/context'
import type { OutboxItem } from '@/lib/offline/outbox'
import type { SyncSnapshot } from '@/lib/offline/sync-controller'
import en from '@/messages/en.json'
import es from '@/messages/es.json'
import { SyncChip } from './sync-chip'
import { DataFreshness } from './data-freshness'
import { InstallCard } from './install-card'
import { UpdateToast } from './update-toast'

afterEach(cleanup)

const base: SyncSnapshot = {
  available: true,
  online: true,
  phase: 'idle',
  pending: 0,
  attention: 0,
  items: [],
  notices: [],
  lastSyncedAt: null,
  nextAttemptAt: null,
  failures: 0,
  lastFailure: null,
}

const controller = { trigger: vi.fn(), retryAttention: vi.fn(), discard: vi.fn(), dismiss: vi.fn() }

function item(overrides: Partial<OutboxItem> = {}): OutboxItem {
  return {
    seq: 1,
    userId: 'u',
    clientId: 'c1',
    kind: 'create',
    status: 'pending',
    attempts: 0,
    createdAt: 1,
    lastAttemptAt: null,
    lastError: null,
    payload: {
      client_id: 'c1',
      instrument_id: 'i',
      mode: 'stopwatch',
      source: 'timer',
      started_at: '2026-03-01T10:00:00.000Z',
      duration_seconds: 1800,
    },
    ...overrides,
  } as OutboxItem
}

function wrap(snapshot: Partial<SyncSnapshot>, extra: Partial<OfflineContextValue> = {}, locale: 'es' | 'en' = 'es') {
  const value = {
    controller,
    snapshot: { ...base, ...snapshot },
    online: true,
    ...extra,
  } as unknown as OfflineContextValue
  const ui = (node: React.ReactElement) => (
    <NextIntlClientProvider locale={locale} messages={locale === 'es' ? es : en} timeZone="UTC">
      <OfflineContext.Provider value={value}>{node}</OfflineContext.Provider>
    </NextIntlClientProvider>
  )
  return ui
}

describe('SyncChip', () => {
  it('renders nothing outside the offline provider', () => {
    const { container } = render(
      <NextIntlClientProvider locale="es" messages={es}>
        <SyncChip />
      </NextIntlClientProvider>,
    )
    expect(container.textContent).toBe('')
  })

  it.each([
    [{}, 'Sincronizado'],
    [{ pending: 2 }, '2 prácticas pendientes'],
    [{ pending: 1 }, '1 práctica pendiente'],
    [{ online: false }, 'Sin conexión'],
    [{ online: false, pending: 3 }, 'Sin conexión · 3 pendientes'],
    [{ phase: 'syncing' as const, pending: 2 }, 'Sincronizando 2 prácticas…'],
    [{ phase: 'waiting' as const, pending: 2 }, 'Error al sincronizar · reintentando'],
    [{ attention: 1 }, '1 práctica necesita atención'],
    [{ phase: 'auth' as const, pending: 1 }, 'Inicia sesión para sincronizar'],
    [{ available: false }, 'Sin almacenamiento local'],
  ])('shows %j as “%s”', (snapshot, label) => {
    render(wrap(snapshot)(<SyncChip />))
    expect(screen.getByRole('button', { name: label })).toBeTruthy()
  })

  it('is English too', () => {
    render(wrap({ online: false, pending: 2 }, {}, 'en')(<SyncChip />))
    expect(screen.getByRole('button', { name: 'Offline · 2 pending' })).toBeTruthy()
  })

  it('is a 44px target, exposes expanded state and announces only on change, politely', () => {
    const { rerender } = render(wrap({})(<SyncChip />))
    const button = screen.getByRole('button')
    expect(button.className).toContain('min-h-11')
    expect(button.getAttribute('aria-expanded')).toBe('false')
    const live = screen.getByRole('status')
    expect(live.getAttribute('aria-live')).toBe('polite')
    expect(live.textContent).toBe('') // nothing announced on first render
    rerender(wrap({ online: false, pending: 1 })(<SyncChip />))
    expect(screen.getByRole('status').textContent).toBe('Sin conexión · 1 pendiente')
    rerender(wrap({ online: false, pending: 1, lastSyncedAt: 5 })(<SyncChip />))
    expect(screen.getByRole('status').textContent).toBe('Sin conexión · 1 pendiente') // same state: unchanged
  })

  it('the panel lists pending practices and syncs now; Escape closes it', () => {
    render(wrap({ pending: 1, items: [item()], lastSyncedAt: Date.UTC(2026, 2, 1, 9, 0) })(<SyncChip />))
    fireEvent.click(screen.getByRole('button', { name: '1 práctica pendiente' }))
    const panel = screen.getByRole('region', { name: 'Estado de sincronización' })
    expect(panel.textContent).toContain('Guardada en el dispositivo, pendiente de sincronizar')
    expect(panel.textContent).toContain('30 min')
    expect(panel.textContent).toContain('Última sincronización')
    fireEvent.click(screen.getByRole('button', { name: 'Sincronizar ahora' }))
    expect(controller.trigger).toHaveBeenCalledWith('manual')
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.queryByRole('region')).toBeNull()
  })

  it('offline: “Sincronizar ahora” is disabled and the hint says why', () => {
    render(wrap({ online: false, pending: 1, items: [item()] })(<SyncChip />))
    fireEvent.click(screen.getByRole('button', { name: /Sin conexión/ }))
    expect((screen.getByRole('button', { name: 'Sincronizar ahora' }) as HTMLButtonElement).disabled).toBe(true)
    expect(screen.getByText('Sincronizar requiere conexión.')).toBeTruthy()
  })

  it('an item that needs attention shows the reason with retry and discard', () => {
    const refused = item({ status: 'attention', lastError: { code: 'SESSION_IN_FUTURE', message: 'x' } })
    render(wrap({ attention: 1, items: [refused] })(<SyncChip />))
    fireEvent.click(screen.getByRole('button', { name: '1 práctica necesita atención' }))
    expect(screen.getByText(/Revisa la hora de tu dispositivo/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }))
    expect(controller.retryAttention).toHaveBeenCalledWith(1)
    fireEvent.click(screen.getByRole('button', { name: 'Descartar' }))
    expect(controller.discard).toHaveBeenCalledWith(1)
  })

  it('shows the server-wins note after a conflict and lets the user dismiss it', () => {
    render(wrap({ notices: [{ id: 7, type: 'conflict', sessionId: 's', at: 1 }] })(<SyncChip />))
    fireEvent.click(screen.getByRole('button', { name: 'Sincronizado' }))
    expect(screen.getByText(/se mantuvo la versión del servidor/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Entendido' }))
    expect(controller.dismiss).toHaveBeenCalledWith(7)
  })
})

describe('DataFreshness', () => {
  const stamp = Date.UTC(2026, 2, 1, 9, 30)
  const online = (value: boolean) => Object.defineProperty(navigator, 'onLine', { value, configurable: true })
  afterEach(() => online(true))

  it('shows “datos de <fecha>” when offline, and nothing for fresh online data', () => {
    online(false)
    const { rerender } = render(wrap({})(<DataFreshness updatedAt={stamp} stale={false} />))
    expect(screen.getByRole('note').textContent).toMatch(/^Datos de 1 mar 2026/)
    online(true)
    act(() => void window.dispatchEvent(new Event('online')))
    rerender(wrap({})(<DataFreshness updatedAt={stamp} stale={false} />))
    expect(screen.queryByRole('note')).toBeNull()
  })

  it('shows it for stale data while online too (a refresh that is failing), never without data', () => {
    render(wrap({})(<DataFreshness updatedAt={stamp} stale />))
    expect(screen.getByRole('note')).toBeTruthy()
    cleanup()
    online(false)
    render(wrap({})(<DataFreshness updatedAt={0} stale />))
    expect(screen.queryByRole('note')).toBeNull()
  })
})

describe('InstallCard', () => {
  const install = (view: 'hidden' | 'prompt' | 'ios') => ({
    install: { view, prompt: vi.fn(), dismiss: vi.fn() },
  })

  it('is hidden when there is nothing to offer', () => {
    const { container } = render(wrap({}, install('hidden'))(<InstallCard />))
    expect(container.textContent).toBe('')
  })

  it('offers the browser prompt and can be dismissed', () => {
    const extra = install('prompt')
    render(wrap({}, extra)(<InstallCard />))
    fireEvent.click(screen.getByRole('button', { name: 'Instalar' }))
    expect(extra.install.prompt).toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Ocultar por ahora' }))
    expect(extra.install.dismiss).toHaveBeenCalled()
  })

  it('on iOS shows the Add to Home Screen steps instead of a button', () => {
    render(wrap({}, install('ios'))(<InstallCard />))
    expect(screen.getByText(/Elige «Agregar a inicio»/)).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Instalar' })).toBeNull()
  })
})

describe('UpdateToast', () => {
  afterEach(() => localStorage.clear())

  it('stays out of the way until a new version is waiting, then asks; the update only runs on the button', () => {
    const apply = vi.fn()
    const { rerender } = render(wrap({}, { update: { ready: false, apply } })(<UpdateToast />))
    expect(screen.queryByRole('status')).toBeNull()
    rerender(wrap({}, { update: { ready: true, apply } })(<UpdateToast />))
    expect(screen.getByText('Hay una versión nueva')).toBeTruthy()
    expect(apply).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Actualizar' }))
    expect(apply).toHaveBeenCalledOnce()
  })

  it('can be postponed', () => {
    render(wrap({}, { update: { ready: true, apply: vi.fn() } })(<UpdateToast />))
    fireEvent.click(screen.getByRole('button', { name: 'Más tarde' }))
    expect(screen.queryByText('Hay una versión nueva')).toBeNull()
  })

  it('never offers to reload in the middle of a practice', () => {
    localStorage.setItem(
      'practice.active-session.v1',
      JSON.stringify({
        clientId: 'client-id-1',
        instrumentId: 'i',
        mode: 'stopwatch',
        targetSeconds: null,
        status: 'running',
        segments: [{ start: Date.UTC(2026, 2, 1), end: null }],
        title: '',
        goal: '',
        notes: '',
        mood: null,
        focus: null,
        savedSeconds: null,
        targetNotified: false,
        lastPersistedAt: Date.UTC(2026, 2, 1),
      }),
    )
    render(wrap({}, { update: { ready: true, apply: vi.fn() } })(<UpdateToast />))
    expect((screen.getByRole('button', { name: 'Actualizar' }) as HTMLButtonElement).disabled).toBe(true)
    expect(screen.getByText('Termina tu práctica en curso antes de actualizar.')).toBeTruthy()
  })
})
