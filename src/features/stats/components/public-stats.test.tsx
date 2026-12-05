// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import { createTranslator } from 'next-intl'
import { afterEach, describe, expect, it, vi } from 'vitest'
import es from '@/messages/es.json'
import { PublicStatsBlock } from './public-stats'

vi.mock('next-intl/server', () => ({
  getTranslations: async (namespace: 'publicProfile.stats') =>
    createTranslator({ locale: 'es', messages: es, namespace }),
}))

afterEach(cleanup)

const stats = {
  totalSeconds: 3000,
  sessionsCount: 4,
  activeDays: 4,
  last30Seconds: 1800,
  last30Sessions: 3,
  last30ActiveDays: 3,
  currentStreak: 3,
  longestStreak: 7,
}

describe('PublicStatsBlock', () => {
  it('shows only totals and streaks, and says that notes, mood and focus are never shared', async () => {
    render(await PublicStatsBlock({ stats }))
    const region = screen.getByRole('region', { name: 'Estadísticas' })
    expect(region.textContent).toContain('50 min')
    expect(region.textContent).toContain('30 min')
    expect(region.textContent).toContain('3 días')
    expect(region.textContent).toContain('7 días')
    expect(region.textContent).toContain('nunca tus notas, tu ánimo ni tu focus')
    expect(region.textContent).not.toMatch(/mood:|focus:/i)
  })

  it('shows one neutral sentence when the stats are not shared, whatever the reason', async () => {
    render(await PublicStatsBlock({ stats: null }))
    expect(screen.getByText('Las estadísticas de esta persona no están disponibles.')).toBeTruthy()
    expect(screen.queryByRole('definition')).toBeNull()
  })
})
