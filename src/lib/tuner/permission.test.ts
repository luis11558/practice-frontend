import { describe, expect, it } from 'vitest'
import { classifyMicError, initialMicState, micBlocker } from './permission'

const named = (name: string) => Object.assign(new Error('x'), { name })

describe('micBlocker', () => {
  const ok = { isSecureContext: true, hasGetUserMedia: true, hasAudioContext: true }
  it('allows a secure context with getUserMedia and AudioContext', () => {
    expect(micBlocker(ok)).toBeNull()
  })
  it('insecure context wins over unsupported', () => {
    expect(micBlocker({ ...ok, isSecureContext: false, hasGetUserMedia: false })).toBe('insecure')
  })
  it('unsupported without getUserMedia or AudioContext', () => {
    expect(micBlocker({ ...ok, hasGetUserMedia: false })).toBe('unsupported')
    expect(micBlocker({ ...ok, hasAudioContext: false })).toBe('unsupported')
  })
})

describe('classifyMicError', () => {
  it('maps the DOMException names to a state', () => {
    expect(classifyMicError(named('NotAllowedError'))).toBe('denied')
    expect(classifyMicError(named('SecurityError'))).toBe('denied')
    expect(classifyMicError(named('NotFoundError'))).toBe('no-device')
    expect(classifyMicError(named('OverconstrainedError'))).toBe('no-device')
    expect(classifyMicError(named('NotReadableError'))).toBe('busy')
    expect(classifyMicError(named('AbortError'))).toBe('busy')
    expect(classifyMicError(named('TypeError'))).toBe('unsupported')
    expect(classifyMicError(named('Whatever'))).toBe('error')
  })
  it('never throws on odd values', () => {
    for (const value of [null, undefined, 'x', 7, {}]) expect(classifyMicError(value)).toBe('error')
  })
})

describe('initialMicState', () => {
  it('denied from the Permissions API, no device from enumerateDevices, else prompt', () => {
    expect(initialMicState('denied', 1)).toBe('denied')
    expect(initialMicState('granted', 0)).toBe('no-device')
    expect(initialMicState('prompt', 1)).toBe('prompt')
    expect(initialMicState(null, null)).toBe('prompt')
  })
})
