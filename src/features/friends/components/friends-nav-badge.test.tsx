// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import { NextIntlClientProvider } from 'next-intl'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { NavLink } from '@/components/layout/nav-link'
import en from '@/messages/en.json'
import es from '@/messages/es.json'
import { FriendsNavBadge } from './friends-nav-badge'

const api = vi.hoisted(() => ({ get: vi.fn() }))
vi.mock('@/lib/api/browser', () => ({ createBrowserApiClient: () => api }))
vi.mock('next/navigation', () => ({ usePathname: () => '/' }))

const row = (id: string) => ({
  id,
  nickname: `u${id}`,
  display_name: null,
  avatar_path: null,
  created_at: '2026-12-03T10:00:00Z',
})

function renderBadge(locale: 'es' | 'en' = 'es') {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <NextIntlClientProvider locale={locale} messages={locale === 'es' ? es : en}>
      <QueryClientProvider client={client}>
        <NavLink href="/friends" label="Friends" icon={<svg />} variant="sidebar" badge={<FriendsNavBadge />} />
      </QueryClientProvider>
    </NextIntlClientProvider>,
  )
}

afterEach(() => cleanup())

describe('FriendsNavBadge', () => {
  it('counts the pending received requests and reads as text', async () => {
    api.get.mockResolvedValue([row('1'), row('2')])
    renderBadge()
    await waitFor(() => expect(screen.getByText('2 solicitudes de amistad pendientes')).toBeTruthy())
    expect(api.get).toHaveBeenCalledWith('/v1/friend-requests', expect.objectContaining({ query: { box: 'incoming' } }))
    expect(screen.getByRole('link', { name: /Friends.*2 solicitudes/ })).toBeTruthy()
  })

  it('shows nothing for zero requests', async () => {
    api.get.mockResolvedValue([])
    renderBadge()
    await waitFor(() => expect(api.get).toHaveBeenCalled())
    expect(screen.getByRole('link', { name: 'Friends' })).toBeTruthy()
  })

  it('shows nothing when the count cannot be loaded (never a wrong number)', async () => {
    api.get.mockRejectedValue(new Error('offline'))
    renderBadge('en')
    await waitFor(() => expect(api.get).toHaveBeenCalled())
    expect(screen.getByRole('link', { name: 'Friends' })).toBeTruthy()
  })

  it('uses the singular in English', async () => {
    api.get.mockResolvedValue([row('1')])
    renderBadge('en')
    await waitFor(() => expect(screen.getByText('1 pending friend request')).toBeTruthy())
  })
})
