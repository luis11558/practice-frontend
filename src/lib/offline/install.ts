/** Install prompt rules (pure). The card lives in Profile; it never interrupts a flow. */

export const INSTALL_DISMISS_KEY = 'pwa.install-dismissed'
export const INSTALL_SNOOZE_MS = 30 * 24 * 60 * 60 * 1000

export type InstallView = 'hidden' | 'prompt' | 'ios'

/** iOS Safari has no `beforeinstallprompt`: the only way is Share → Add to Home Screen. */
export function isIosSafari(userAgent: string, maxTouchPoints = 0): boolean {
  const ios = /iPad|iPhone|iPod/.test(userAgent) || (/Macintosh/.test(userAgent) && maxTouchPoints > 1) // iPadOS
  if (!ios) return false
  // Other iOS browsers (Chrome, Firefox, Edge) cannot add to the home screen except through Safari's own share sheet.
  return /Safari/.test(userAgent) && !/CriOS|FxiOS|EdgiOS|OPiOS/.test(userAgent)
}

export function installView(input: {
  standalone: boolean
  hasPrompt: boolean
  ios: boolean
  dismissedAt: number | null
  now: number
}): InstallView {
  if (input.standalone) return 'hidden'
  if (input.dismissedAt !== null && input.now - input.dismissedAt < INSTALL_SNOOZE_MS) return 'hidden'
  if (input.hasPrompt) return 'prompt'
  if (input.ios) return 'ios'
  return 'hidden'
}

export function readDismissedAt(storage: Pick<Storage, 'getItem'>): number | null {
  try {
    const raw = storage.getItem(INSTALL_DISMISS_KEY)
    const value = raw === null ? NaN : Number(raw)
    return Number.isFinite(value) ? value : null
  } catch {
    return null
  }
}

export function writeDismissedAt(storage: Pick<Storage, 'setItem'>, now: number): void {
  try {
    storage.setItem(INSTALL_DISMISS_KEY, String(now))
  } catch {
    // blocked storage: the card simply comes back next visit
  }
}
