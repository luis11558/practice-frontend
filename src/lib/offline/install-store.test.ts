// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { INSTALL_DISMISS_KEY } from './install'
import { installStore, requestPersistentStorage } from './install-store'

const USER_AGENT = vi.spyOn(navigator, 'userAgent', 'get')
const CHROME = 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/123.0 Mobile Safari/537.36'
const SAFARI_IPHONE =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1'

function promptEvent() {
  const event = new Event('beforeinstallprompt', { cancelable: true }) as Event & {
    prompt: ReturnType<typeof vi.fn>
    userChoice: Promise<{ outcome: string }>
  }
  event.prompt = vi.fn().mockResolvedValue(undefined)
  event.userChoice = Promise.resolve({ outcome: 'accepted' })
  return event
}

beforeEach(() => {
  localStorage.clear()
  installStore.reset()
  USER_AGENT.mockReturnValue(CHROME)
  window.matchMedia = vi.fn().mockReturnValue({ matches: false }) as never
})
afterEach(() => installStore.reset())

describe('installStore', () => {
  it('is hidden on the server and until the browser offers something', () => {
    expect(installStore.getServerSnapshot()).toBe('hidden')
    expect(installStore.getSnapshot()).toBe('hidden')
  })

  it('captures the browser prompt (and stops the mini-infobar), offers it once, then hides', async () => {
    const listener = vi.fn()
    installStore.subscribe(listener)
    const event = promptEvent()
    installStore.capture(event)
    expect(event.defaultPrevented).toBe(true)
    expect(installStore.getSnapshot()).toBe('prompt')
    await installStore.prompt()
    expect(event.prompt).toHaveBeenCalledOnce()
    expect(installStore.getSnapshot()).toBe('hidden')
    expect(listener).toHaveBeenCalled()
    await installStore.prompt() // nothing left to prompt
    expect(event.prompt).toHaveBeenCalledOnce()
  })

  it('shows the Add to Home Screen steps on iOS Safari', () => {
    USER_AGENT.mockReturnValue(SAFARI_IPHONE)
    expect(installStore.getSnapshot()).toBe('ios')
  })

  it('dismissing hides it and remembers across visits', () => {
    installStore.capture(promptEvent())
    installStore.dismiss(Date.now())
    expect(installStore.getSnapshot()).toBe('hidden')
    expect(localStorage.getItem(INSTALL_DISMISS_KEY)).not.toBeNull()
  })

  it('an installed app (standalone display mode or appinstalled) never shows it', () => {
    installStore.capture(promptEvent())
    window.matchMedia = vi.fn().mockReturnValue({ matches: true }) as never
    expect(installStore.getSnapshot()).toBe('hidden')
    window.matchMedia = vi.fn().mockReturnValue({ matches: false }) as never
    installStore.markInstalled()
    expect(installStore.getSnapshot()).toBe('hidden')
  })
})

describe('requestPersistentStorage', () => {
  it('asks once, accepts an existing grant and never throws', async () => {
    const persist = vi.fn().mockResolvedValue(true)
    expect(await requestPersistentStorage({ persist, persisted: vi.fn().mockResolvedValue(false) })).toBe(true)
    expect(persist).toHaveBeenCalledOnce()
    const again = vi.fn()
    expect(await requestPersistentStorage({ persist: again, persisted: vi.fn().mockResolvedValue(true) })).toBe(true)
    expect(again).not.toHaveBeenCalled()
    expect(
      await requestPersistentStorage({ persist: vi.fn().mockRejectedValue(new Error('no')), persisted: vi.fn() }),
    ).toBe(false)
    expect(await requestPersistentStorage(undefined)).toBe(false)
  })
})
