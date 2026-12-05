import { SW_MESSAGES } from './sw-policy'

export const SW_URL = '/serwist/sw.js'

/** The worker is a production feature (dev chunks are not stable files, caching them would serve stale code). */
export function shouldRegisterServiceWorker(input: { production: boolean; supported: boolean }): boolean {
  return input.production && input.supported
}

type WorkerLike = {
  state: string
  postMessage(message: unknown): void
  addEventListener(type: 'statechange', fn: () => void): void
}

type RegistrationLike = {
  waiting: WorkerLike | null
  installing: WorkerLike | null
  addEventListener(type: 'updatefound', fn: () => void): void
  update(): Promise<unknown>
}

export type ServiceWorkerHost = {
  controller: unknown
  register(url: string, options: { scope: string }): Promise<RegistrationLike>
  addEventListener(type: 'controllerchange' | 'message', fn: (event: never) => void): void
}

/**
 * Registers the worker and reports when an UPDATED worker is installed and waiting. A first install (no
 * controller yet) is not an update, so it never raises the toast. Returns a function that checks for a new version.
 */
export async function registerServiceWorker(
  host: ServiceWorkerHost,
  onUpdateReady: (apply: () => void) => void,
): Promise<{ checkForUpdate: () => void }> {
  const registration = await host.register(SW_URL, { scope: '/' })
  const announce = (worker: WorkerLike) => onUpdateReady(() => applyUpdate(host, worker))

  if (registration.waiting && host.controller) announce(registration.waiting)
  registration.addEventListener('updatefound', () => {
    const worker = registration.installing
    if (!worker) return
    worker.addEventListener('statechange', () => {
      if (worker.state === 'installed' && host.controller) announce(worker)
    })
  })
  return { checkForUpdate: () => void registration.update().catch(() => undefined) }
}

/** The user accepted: the waiting worker takes over and the page reloads once it controls it (never automatic). */
export function applyUpdate(
  host: Pick<ServiceWorkerHost, 'addEventListener'>,
  worker: Pick<WorkerLike, 'postMessage'>,
  reload: () => void = () => window.location.reload(),
): void {
  let reloaded = false
  host.addEventListener('controllerchange', () => {
    if (reloaded) return
    reloaded = true
    reload()
  })
  worker.postMessage({ type: SW_MESSAGES.skipWaiting })
}
