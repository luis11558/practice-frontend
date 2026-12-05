import { installView, isIosSafari, readDismissedAt, writeDismissedAt, type InstallView } from './install'

/** Chromium's `beforeinstallprompt` event: not in the DOM lib. */
export type InstallPromptEvent = Event & { prompt(): Promise<void>; userChoice: Promise<{ outcome: string }> }

/**
 * Tiny external store for the install card. The browser fires `beforeinstallprompt` once, early, so it is captured
 * here (not in a component that may mount later) and read with `useSyncExternalStore`.
 */
let deferred: InstallPromptEvent | null = null
let installed = false
const listeners = new Set<() => void>()
const emit = () => {
  for (const listener of listeners) listener()
}

function standalone(): boolean {
  return (
    installed ||
    window.matchMedia('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  )
}

export const installStore = {
  subscribe(listener: () => void): () => void {
    listeners.add(listener)
    return () => listeners.delete(listener)
  },
  /** Primitive result, so React compares it by value. */
  getSnapshot(): InstallView {
    return installView({
      standalone: standalone(),
      hasPrompt: deferred !== null,
      ios: isIosSafari(navigator.userAgent, navigator.maxTouchPoints),
      dismissedAt: readDismissedAt(window.localStorage),
      now: Date.now(),
    })
  },
  getServerSnapshot(): InstallView {
    return 'hidden'
  },
  capture(event: Event): void {
    event.preventDefault()
    deferred = event as InstallPromptEvent
    emit()
  },
  markInstalled(): void {
    deferred = null
    installed = true
    emit()
  },
  async prompt(): Promise<void> {
    const event = deferred
    if (!event) return
    await event.prompt()
    await event.userChoice.catch(() => undefined)
    deferred = null // a prompt event can be used once
    emit()
  },
  dismiss(now: number = Date.now()): void {
    writeDismissedAt(window.localStorage, now)
    emit()
  },
  /** Test hook. */
  reset(): void {
    deferred = null
    installed = false
    emit()
  },
}

/**
 * Asks the browser not to evict this origin's storage (outbox included) under pressure. Only worth asking once the
 * app is installed, when browsers are most willing to grant it. Never throws; `false` = not granted or unsupported.
 */
export async function requestPersistentStorage(
  storage: Pick<StorageManager, 'persist' | 'persisted'> | undefined = navigator.storage,
): Promise<boolean> {
  try {
    if (!storage?.persist) return false
    if (await storage.persisted?.()) return true
    return await storage.persist()
  } catch {
    return false
  }
}
