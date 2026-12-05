import { describe, expect, it, vi } from 'vitest'
import { SW_MESSAGES } from './sw-policy'
import {
  applyUpdate,
  registerServiceWorker,
  shouldRegisterServiceWorker,
  SW_URL,
  type ServiceWorkerHost,
} from './sw-register'

describe('shouldRegisterServiceWorker', () => {
  it('only in production and where service workers exist', () => {
    expect(shouldRegisterServiceWorker({ production: true, supported: true })).toBe(true)
    expect(shouldRegisterServiceWorker({ production: false, supported: true })).toBe(false)
    expect(shouldRegisterServiceWorker({ production: true, supported: false })).toBe(false)
  })
})

type WorkerStub = { state: string; postMessage: ReturnType<typeof vi.fn>; addEventListener: ReturnType<typeof vi.fn> }

function fakeHost(opts: { controller: unknown; waiting?: WorkerStub | null }) {
  const registrationListeners: Record<string, () => void> = {}
  const hostListeners: Record<string, (event: never) => void> = {}
  const registration = {
    waiting: opts.waiting ?? null,
    installing: null as WorkerStub | null,
    addEventListener: (type: string, fn: () => void) => void (registrationListeners[type] = fn),
    update: vi.fn().mockResolvedValue(undefined),
  }
  const host: ServiceWorkerHost = {
    controller: opts.controller,
    register: vi.fn().mockResolvedValue(registration),
    addEventListener: (type, fn) => void (hostListeners[type] = fn),
  }
  return { host, registration, registrationListeners, hostListeners }
}

describe('registerServiceWorker', () => {
  it('registers /serwist/sw.js with scope /', async () => {
    const { host } = fakeHost({ controller: null })
    await registerServiceWorker(host, vi.fn())
    expect(host.register).toHaveBeenCalledWith(SW_URL, { scope: '/' })
    expect(SW_URL).toBe('/serwist/sw.js')
  })

  it('a first install (no controller yet) is not an update: no toast', async () => {
    const onUpdate = vi.fn()
    const { host, registration, registrationListeners } = fakeHost({ controller: null })
    await registerServiceWorker(host, onUpdate)
    const installing = { state: 'installing', postMessage: vi.fn(), addEventListener: vi.fn() }
    registration.installing = installing
    registrationListeners.updatefound?.()
    const statechange = installing.addEventListener.mock.calls[0]![1] as () => void
    installing.state = 'installed'
    statechange()
    expect(onUpdate).not.toHaveBeenCalled()
  })

  it('an updated worker that finishes installing raises the toast, and applying it asks it to skip waiting then reloads once', async () => {
    const onUpdate = vi.fn()
    const { host, registration, registrationListeners, hostListeners } = fakeHost({ controller: {} })
    await registerServiceWorker(host, onUpdate)
    const installing = { state: 'installing', postMessage: vi.fn(), addEventListener: vi.fn() }
    registration.installing = installing
    registrationListeners.updatefound?.()
    const statechange = installing.addEventListener.mock.calls[0]![1] as () => void
    statechange() // still installing
    expect(onUpdate).not.toHaveBeenCalled()
    installing.state = 'installed'
    statechange()
    expect(onUpdate).toHaveBeenCalledOnce()

    const reload = vi.fn()
    const apply = onUpdate.mock.calls[0]![0] as () => void
    // nothing happens until the user accepts
    expect(installing.postMessage).not.toHaveBeenCalled()
    apply()
    expect(installing.postMessage).toHaveBeenCalledWith({ type: SW_MESSAGES.skipWaiting })
    expect(typeof hostListeners.controllerchange).toBe('function')
    expect(reload).not.toHaveBeenCalled()
  })

  it('a worker already waiting at load (and a controller) raises the toast', async () => {
    const onUpdate = vi.fn()
    const waiting = { state: 'installed', postMessage: vi.fn(), addEventListener: vi.fn() }
    const { host } = fakeHost({ controller: {}, waiting })
    await registerServiceWorker(host, onUpdate)
    expect(onUpdate).toHaveBeenCalledOnce()
  })

  it('checkForUpdate asks the browser to look for a new worker and swallows failures', async () => {
    const { host, registration } = fakeHost({ controller: {} })
    registration.update.mockRejectedValue(new Error('offline'))
    const { checkForUpdate } = await registerServiceWorker(host, vi.fn())
    expect(() => checkForUpdate()).not.toThrow()
    expect(registration.update).toHaveBeenCalledOnce()
  })
})

describe('applyUpdate', () => {
  it('reloads exactly once, when the new worker takes control', () => {
    let onChange: (() => void) | undefined
    const host = {
      addEventListener: (_type: 'controllerchange' | 'message', fn: (e: never) => void) =>
        void (onChange = fn as () => void),
    }
    const worker = { postMessage: vi.fn() }
    const reload = vi.fn()
    applyUpdate(host, worker, reload)
    expect(worker.postMessage).toHaveBeenCalledWith({ type: 'SKIP_WAITING' })
    expect(reload).not.toHaveBeenCalled()
    onChange?.()
    onChange?.()
    expect(reload).toHaveBeenCalledTimes(1)
  })
})
