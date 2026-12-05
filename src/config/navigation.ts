import { BarChart3, Gauge, Home, type LucideIcon, Music2, User, Users } from 'lucide-react'

export type NavLabelKey = 'home' | 'stats' | 'friends' | 'profile' | 'metronome' | 'tuner'

export type NavItem = {
  href: string
  labelKey: NavLabelKey
  icon: LucideIcon
}

/** Primary destinations: sidebar (desktop/rail) and bottom nav (mobile, FAB sits in the middle). */
export const MAIN_NAV: readonly NavItem[] = [
  { href: '/', labelKey: 'home', icon: Home },
  { href: '/stats', labelKey: 'stats', icon: BarChart3 },
  { href: '/friends', labelKey: 'friends', icon: Users },
  { href: '/profile', labelKey: 'profile', icon: User },
]

/** "Herramientas" group (sidebar only; on mobile they live inside the practice screen and Home). */
export const TOOLS_NAV: readonly NavItem[] = [
  { href: '/tools/metronome', labelKey: 'metronome', icon: Music2 },
  { href: '/tools/tuner', labelKey: 'tuner', icon: Gauge },
]

export const PRACTICE_HREF = '/practice'
export const FRIENDS_HREF = '/friends'

/** `/` matches only itself; every other item also matches its nested routes. */
export function isNavItemActive(pathname: string, href: string): boolean {
  if (href === '/') return pathname === '/'
  return pathname === href || pathname.startsWith(`${href}/`)
}
