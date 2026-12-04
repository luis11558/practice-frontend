// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest'
import { startSession } from './session'
import { ACTIVE_KEY, clearActiveSession, parseActiveSession, readActiveSession, writeActiveSession } from './storage'

const T0 = Date.UTC(2026, 2, 1, 10, 0, 0)
const make = () =>
  startSession({ clientId: 'c0000000-0000-4000-8000-000000000001', instrumentId: 'i1', mode: 'stopwatch' }, T0)

describe('active session hardening (verify T4.4/T4.5)', () => {
  it.each([[9e15], [-1], [-9e15]])('rejects segment timestamps outside a sane range (%s)', (start) => {
    expect(parseActiveSession(JSON.stringify({ ...make(), segments: [{ start, end: null }] }))).toBeNull()
  })
})

describe('active session persistence', () => {
  beforeEach(() => localStorage.clear())

  it('survives a reload: what was written is what is read', () => {
    const s = make()
    writeActiveSession(s, T0 + 5000)
    const back = readActiveSession()
    expect(back).toEqual({ ...s, lastPersistedAt: T0 + 5000 })
  })

  it('clearing removes it', () => {
    writeActiveSession(make(), T0)
    clearActiveSession()
    expect(localStorage.getItem(ACTIVE_KEY)).toBeNull()
    expect(readActiveSession()).toBeNull()
  })

  it.each([
    ['not json', '{nope'],
    ['wrong shape', JSON.stringify({ hello: 'world' })],
    ['bad mode', JSON.stringify({ ...make(), mode: 'sprint' })],
    ['countdown without target', JSON.stringify({ ...make(), mode: 'countdown', targetSeconds: null })],
    ['no segments', JSON.stringify({ ...make(), segments: [] })],
    ['running without an open segment', JSON.stringify({ ...make(), segments: [{ start: 1, end: 2 }] })],
    ['bad mood', JSON.stringify({ ...make(), mood: 'ecstatic' })],
  ])('ignores corrupted data (%s) instead of crashing', (_name, raw) => {
    expect(parseActiveSession(raw)).toBeNull()
  })
})
