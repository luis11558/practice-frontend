// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { NextIntlClientProvider } from 'next-intl'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { startSession, pause } from '@/lib/practice/session'
import { writeActiveSession } from '@/lib/practice/storage'
import en from '@/messages/en.json'
import es from '@/messages/es.json'
import { ActiveSessionBanner } from './active-session-banner'
import { SessionSavedNotice } from './session-saved-notice'

const nav = vi.hoisted(() => ({ pathname: '/' }))
vi.mock('next/navigation', () => ({ usePathname: () => nav.pathname }))

const T0 = Date.UTC(2026, 2, 1, 18, 0, 0)
const wrap = (ui: React.ReactElement, messages: Record<string, unknown> = es, locale: 'es' | 'en' = 'es') => (
  <NextIntlClientProvider locale={locale} messages={messages}>
    {ui}
  </NextIntlClientProvider>
)

beforeEach(() => {
  localStorage.clear()
  nav.pathname = '/'
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(T0 + 42 * 60_000 + 10_000)
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

describe('ActiveSessionBanner', () => {
  const stored = () =>
    startSession({ clientId: 'c0000000-0000-4000-8000-000000000001', instrumentId: 'i1', mode: 'stopwatch' }, T0)

  it('offers to continue a practice in progress anywhere but /practice', () => {
    writeActiveSession(stored(), T0)
    render(wrap(<ActiveSessionBanner />))
    expect(screen.getByText('Tienes una práctica en curso')).toBeTruthy()
    expect(screen.getByText('42:10')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Continuar' }).getAttribute('href')).toBe('/practice')
  })

  it('says paused for a paused practice', () => {
    writeActiveSession(pause(stored(), T0 + 60_000), T0)
    render(wrap(<ActiveSessionBanner />))
    expect(screen.getByText('Tienes una práctica en pausa')).toBeTruthy()
    expect(screen.getByText('01:00')).toBeTruthy()
  })

  it('renders nothing without a practice or on the practice screen itself', () => {
    const { container } = render(wrap(<ActiveSessionBanner />))
    expect(container.textContent).toBe('')
    cleanup()
    writeActiveSession(stored(), T0)
    nav.pathname = '/practice'
    const onPractice = render(wrap(<ActiveSessionBanner />))
    expect(onPractice.container.textContent).toBe('')
  })

  it('appears when another tab starts a practice (storage event)', () => {
    const { container } = render(wrap(<ActiveSessionBanner />))
    expect(container.textContent).toBe('')
    act(() => writeActiveSession(stored(), T0))
    expect(screen.getByText('Tienes una práctica en curso')).toBeTruthy()
  })
})

describe('SessionSavedNotice', () => {
  it('confirms the saved time in the active language and drops the query string', () => {
    const replace = vi.spyOn(window.history, 'replaceState')
    nav.pathname = '/'
    render(wrap(<SessionSavedNotice seconds={2872} />))
    expect(screen.getByRole('status').textContent).toContain('Práctica guardada')
    expect(screen.getByRole('status').textContent).toContain('Se registraron 47 min 52 s de práctica.')
    expect(replace).toHaveBeenCalledWith(null, '', '/')
    cleanup()
    render(wrap(<SessionSavedNotice seconds={2872} />, en, 'en'))
    expect(screen.getByRole('status').textContent).toContain('47 min 52 s of practice recorded.')
  })

  it('can be dismissed', () => {
    render(wrap(<SessionSavedNotice seconds={600} />))
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar aviso' }))
    expect(screen.queryByRole('status')).toBeNull()
  })
})
