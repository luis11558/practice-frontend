import { describe, expect, it } from 'vitest'
import { INSTALL_SNOOZE_MS, installView, isIosSafari, readDismissedAt, writeDismissedAt } from './install'

const SAFARI_IPHONE =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1'
const CHROME_IOS =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/123.0 Mobile/15E148 Safari/604.1'
const CHROME_ANDROID = 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/123.0 Mobile Safari/537.36'
const IPAD_AS_MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/17.4 Safari/605.1.15'

describe('isIosSafari', () => {
  it('detects Safari on iPhone and on iPadOS (which pretends to be a Mac, but has touch)', () => {
    expect(isIosSafari(SAFARI_IPHONE)).toBe(true)
    expect(isIosSafari(IPAD_AS_MAC, 5)).toBe(true)
  })
  it('is false for desktop Safari, other iOS browsers and Android', () => {
    expect(isIosSafari(IPAD_AS_MAC, 0)).toBe(false)
    expect(isIosSafari(CHROME_IOS)).toBe(false)
    expect(isIosSafari(CHROME_ANDROID)).toBe(false)
  })
})

describe('installView', () => {
  const base = { standalone: false, hasPrompt: false, ios: false, dismissedAt: null, now: 1_000_000_000 }
  it('shows the install button when the browser offered the prompt, the iOS steps on iOS, else nothing', () => {
    expect(installView({ ...base, hasPrompt: true })).toBe('prompt')
    expect(installView({ ...base, ios: true })).toBe('ios')
    expect(installView(base)).toBe('hidden')
  })
  it('never shows once installed', () => {
    expect(installView({ ...base, standalone: true, hasPrompt: true, ios: true })).toBe('hidden')
  })
  it('stays hidden for 30 days after being dismissed, then comes back', () => {
    const dismissedAt = base.now - 1000
    expect(installView({ ...base, hasPrompt: true, dismissedAt })).toBe('hidden')
    expect(installView({ ...base, hasPrompt: true, dismissedAt: base.now - INSTALL_SNOOZE_MS - 1 })).toBe('prompt')
  })
})

describe('dismissal storage', () => {
  it('round-trips and tolerates garbage or blocked storage', () => {
    const data = new Map<string, string>()
    const storage = {
      getItem: (k: string) => data.get(k) ?? null,
      setItem: (k: string, v: string) => void data.set(k, v),
    }
    expect(readDismissedAt(storage)).toBeNull()
    writeDismissedAt(storage, 1234)
    expect(readDismissedAt(storage)).toBe(1234)
    data.set('pwa.install-dismissed', 'abc')
    expect(readDismissedAt(storage)).toBeNull()
    const blocked = {
      getItem: () => {
        throw new Error('blocked')
      },
      setItem: () => {
        throw new Error('blocked')
      },
    }
    expect(readDismissedAt(blocked)).toBeNull()
    expect(() => writeDismissedAt(blocked, 1)).not.toThrow()
  })
})
