import { describe, expect, it } from 'vitest'
import { isNavItemActive, MAIN_NAV, TOOLS_NAV } from './navigation'

describe('isNavItemActive', () => {
  it('matches the root only on the root', () => {
    expect(isNavItemActive('/', '/')).toBe(true)
    expect(isNavItemActive('/stats', '/')).toBe(false)
  })

  it('matches exact and nested paths', () => {
    expect(isNavItemActive('/stats', '/stats')).toBe(true)
    expect(isNavItemActive('/friends/requests', '/friends')).toBe(true)
  })

  it('does not match siblings that share a prefix', () => {
    expect(isNavItemActive('/statsx', '/stats')).toBe(false)
    expect(isNavItemActive('/tools/tuner', '/tools/metronome')).toBe(false)
  })
})

describe('navigation config', () => {
  it('exposes the destinations from doc 06 §4', () => {
    expect(MAIN_NAV.map((i) => i.href)).toEqual(['/', '/stats', '/friends', '/profile'])
    expect(TOOLS_NAV.map((i) => i.href)).toEqual(['/tools/metronome', '/tools/tuner'])
  })
})
