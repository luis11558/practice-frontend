/** What the offline shell (`/~offline`, served by the worker for any failed navigation) renders for the URL the user asked for. */
export type ShellView = 'home' | 'stats' | 'practice' | 'metronome' | 'tuner' | 'unavailable'

export function shellViewFor(pathname: string): ShellView {
  const path = pathname.replace(/\/+$/, '') || '/'
  switch (path) {
    case '/':
      return 'home'
    case '/stats':
      return 'stats'
    case '/practice':
      return 'practice'
    case '/tools/metronome':
      return 'metronome'
    case '/tools/tuner':
      return 'tuner'
    default:
      return 'unavailable'
  }
}

/** Same-origin relative `next` target of the "reconnect" link: only the pathname + search of the current page. */
export function reconnectHref(pathname: string, search: string): string {
  if (!pathname.startsWith('/') || pathname.startsWith('//') || pathname === '/~offline') return '/'
  return `${pathname}${search}`
}
