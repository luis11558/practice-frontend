// @vitest-environment jsdom
import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { NavLink } from './nav-link'

const pathname = vi.hoisted(() => ({ current: '/' }))
vi.mock('next/navigation', () => ({ usePathname: () => pathname.current }))

function renderLink(href: string, variant: 'sidebar' | 'tab' = 'sidebar') {
  render(<NavLink href={href} label="Stats" icon={<svg data-testid="icon" />} variant={variant} />)
  return screen.getByRole('link', { name: 'Stats' })
}

describe('NavLink', () => {
  it('marks the current route with aria-current="page"', () => {
    pathname.current = '/stats'
    expect(renderLink('/stats').getAttribute('aria-current')).toBe('page')
  })

  it('marks nested routes as current', () => {
    pathname.current = '/stats/detail'
    expect(renderLink('/stats').getAttribute('aria-current')).toBe('page')
  })

  it('does not mark other routes', () => {
    pathname.current = '/friends'
    expect(renderLink('/stats').hasAttribute('aria-current')).toBe(false)
  })

  it('renders the same behaviour for the bottom-nav variant', () => {
    pathname.current = '/stats'
    expect(renderLink('/stats', 'tab').getAttribute('aria-current')).toBe('page')
  })
})
