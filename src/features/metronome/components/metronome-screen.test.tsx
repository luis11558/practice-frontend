// @vitest-environment jsdom
import { act, fireEvent, render, screen } from '@testing-library/react'
import { NextIntlClientProvider } from 'next-intl'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DEFAULT_SETTINGS } from '@/lib/metronome/rules'
import es from '@/messages/es.json'
import type { MetronomeData } from '../data'
import { MetronomeScreen } from './metronome-screen'

const db = vi.hoisted(() => ({ update: vi.fn(), eq: vi.fn() }))
vi.mock('@/lib/supabase/client', () => ({
  createClient: () => ({
    from: (table: string) => ({
      update: (patch: unknown) => {
        db.update(table, patch)
        return { eq: (...args: unknown[]) => (db.eq(...args), Promise.resolve({ error: null })) }
      },
    }),
  }),
}))

const created: { oscillators: number }[] = []
class FakeAudioContext {
  currentTime = 0
  state = 'suspended'
  destination = {}
  outputLatency = 0
  stats = { oscillators: 0 }
  constructor() {
    created.push(this.stats)
  }
  resume = vi.fn(async () => {
    this.state = 'running'
  })
  close = vi.fn(async () => {
    this.state = 'closed'
  })
  createGain = () => ({
    gain: {
      value: 1,
      setValueAtTime: vi.fn(),
      linearRampToValueAtTime: vi.fn(),
      exponentialRampToValueAtTime: vi.fn(),
      setTargetAtTime: vi.fn(),
    },
    connect: vi.fn(),
  })
  createOscillator = () => {
    this.stats.oscillators++
    return { type: 'sine', frequency: { value: 0 }, connect: vi.fn(), start: vi.fn(), stop: vi.fn() }
  }
}

const base: MetronomeData = { userId: 'u1', settings: DEFAULT_SETTINGS, keepScreenAwake: false, loadFailed: false }

function renderScreen(over: Partial<MetronomeData> = {}) {
  return render(
    <NextIntlClientProvider locale="es" messages={es} timeZone="UTC">
      <MetronomeScreen {...base} {...over} />
    </NextIntlClientProvider>,
  )
}

beforeEach(() => {
  created.length = 0
  vi.stubGlobal('AudioContext', FakeAudioContext)
  vi.stubGlobal('requestAnimationFrame', () => 0)
  vi.stubGlobal('cancelAnimationFrame', () => undefined)
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
  vi.clearAllMocks()
})

const bpmText = () => document.querySelector('.font-mono.text-7xl')?.textContent

describe('MetronomeScreen', () => {
  it('shows the saved settings and creates no AudioContext until play is pressed (autoplay policy)', () => {
    renderScreen({ settings: { ...DEFAULT_SETTINGS, bpm: 132 } })
    expect(bpmText()).toBe('132')
    expect(screen.getByRole('button', { name: 'Iniciar metrónomo' })).toBeTruthy()
    expect(created).toHaveLength(0)
  })

  it('±1/±5 buttons move the tempo and stop at the 20..300 limits', () => {
    renderScreen({ settings: { ...DEFAULT_SETTINGS, bpm: 298 } })
    fireEvent.click(screen.getByRole('button', { name: 'Subir 5 BPM' }))
    expect(bpmText()).toBe('300')
    expect((screen.getByRole('button', { name: 'Subir 1 BPM' }) as HTMLButtonElement).disabled).toBe(true)
    fireEvent.click(screen.getByRole('button', { name: 'Bajar 5 BPM' }))
    expect(bpmText()).toBe('295')
  })

  it('keyboard: arrows ±1, Shift+arrows ±5', () => {
    renderScreen()
    fireEvent.keyDown(window, { key: 'ArrowUp' })
    expect(bpmText()).toBe('97')
    fireEvent.keyDown(window, { key: 'ArrowDown', shiftKey: true })
    expect(bpmText()).toBe('92')
    fireEvent.keyDown(window, { key: 'ArrowRight', shiftKey: true })
    expect(bpmText()).toBe('97')
  })

  it('typing a BPM clamps it to the range on blur', () => {
    renderScreen()
    const field = screen.getByLabelText('BPM', { selector: 'input[inputmode=numeric]' })
    fireEvent.change(field, { target: { value: '999' } })
    fireEvent.blur(field)
    expect(bpmText()).toBe('300')
    fireEvent.change(field, { target: { value: '5' } })
    fireEvent.blur(field)
    expect(bpmText()).toBe('20')
  })

  it('Space starts (creating and resuming the AudioContext) and stops; the button reflects it', async () => {
    renderScreen()
    await act(async () => {
      fireEvent.keyDown(window, { key: ' ' })
    })
    expect(created).toHaveLength(1)
    expect(created[0]!.oscillators).toBeGreaterThan(0)
    expect(screen.getByRole('button', { name: 'Detener metrónomo' }).getAttribute('aria-pressed')).toBe('true')
    await act(async () => {
      fireEvent.keyDown(window, { key: ' ' })
    })
    expect(screen.getByRole('button', { name: 'Iniciar metrónomo' }).getAttribute('aria-pressed')).toBe('false')
  })

  it('pressing a beat cycles its accent and the label says so', () => {
    renderScreen()
    const beat = () => screen.getByRole('button', { name: /^Pulso 2:/ })
    expect(beat().getAttribute('aria-label')).toContain('Normal')
    fireEvent.click(beat())
    expect(beat().getAttribute('aria-label')).toContain('Suave')
    fireEvent.click(beat())
    expect(beat().getAttribute('aria-label')).toContain('Silencio')
  })

  it('changing the signature resets the accents to that signature', () => {
    renderScreen()
    fireEvent.click(screen.getByRole('button', { name: '6/8' }))
    expect(screen.getAllByRole('button', { name: /^Pulso \d:/ })).toHaveLength(6)
    expect(screen.getByRole('button', { name: /^Pulso 4:/ }).getAttribute('aria-label')).toContain('Normal')
    expect(screen.getByRole('button', { name: /^Pulso 2:/ }).getAttribute('aria-label')).toContain('Suave')
  })

  it('Otro… offers 1–12 beats', () => {
    renderScreen()
    fireEvent.click(screen.getByRole('button', { name: 'Otro…' }))
    const beats = screen.getByLabelText('Pulsos') as HTMLSelectElement
    expect(beats.options).toHaveLength(12)
    fireEvent.change(beats, { target: { value: '11' } })
    expect(screen.getAllByRole('button', { name: /^Pulso \d+:/ })).toHaveLength(11)
  })

  it('saves changed settings to practice_preferences.metronome, debounced (one write for a burst)', async () => {
    vi.useFakeTimers()
    renderScreen()
    for (let i = 0; i < 5; i++) fireEvent.click(screen.getByRole('button', { name: 'Subir 1 BPM' }))
    expect(db.update).not.toHaveBeenCalled()
    await act(async () => {
      await vi.advanceTimersByTimeAsync(900)
    })
    expect(db.update).toHaveBeenCalledTimes(1)
    expect(db.update).toHaveBeenCalledWith('practice_preferences', { metronome: { ...DEFAULT_SETTINGS, bpm: 101 } })
    expect(db.eq).toHaveBeenCalledWith('user_id', 'u1')
  })

  it('does not write anything when nothing changed', async () => {
    vi.useFakeTimers()
    renderScreen()
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2000)
    })
    expect(db.update).not.toHaveBeenCalled()
  })

  it('says so when the saved settings could not be read', () => {
    renderScreen({ loadFailed: true })
    expect(screen.getByText(/No pudimos leer tus ajustes guardados/)).toBeTruthy()
  })

  it('shows an honest message when Web Audio is not available', async () => {
    vi.stubGlobal('AudioContext', undefined)
    renderScreen()
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Iniciar metrónomo' }))
    })
    expect(screen.getByRole('alert').textContent).toContain('no admite Web Audio')
  })

  it('closes the AudioContext when the page unmounts', async () => {
    const { unmount } = renderScreen()
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Iniciar metrónomo' }))
    })
    unmount()
    expect(created).toHaveLength(1)
  })
})
