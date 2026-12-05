// @vitest-environment jsdom
import { act, fireEvent, render, screen } from '@testing-library/react'
import { NextIntlClientProvider } from 'next-intl'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import en from '@/messages/en.json'
import es from '@/messages/es.json'
import type { TunerData } from '../data'
import { TunerScreen } from './tuner-screen'

const db = vi.hoisted(() => ({ update: vi.fn(), insert: vi.fn(), remove: vi.fn() }))
vi.mock('@/lib/supabase/client', () => ({
  createClient: () => ({
    from: (table: string) => ({
      update: (patch: unknown) => ({ eq: () => (db.update(table, patch), Promise.resolve({ error: null })) }),
      insert: (row: Record<string, unknown>) => {
        db.insert(table, row)
        return {
          select: () => ({
            single: () => Promise.resolve({ data: { ...row, id: 'new-1' }, error: null }),
          }),
        }
      },
      delete: () => ({ eq: () => (db.remove(table), Promise.resolve({ error: null })) }),
    }),
  }),
}))

const VIOLIN = 'i-violin'
const data: TunerData = {
  userId: 'u1',
  a4Hz: 440,
  naming: 'english',
  keepScreenAwake: false,
  loadFailed: false,
  instruments: [
    {
      id: VIOLIN,
      name: 'Violín',
      isPrimary: true,
      tunings: [
        { id: 't1', name: 'Estándar (G3 D4 A4 E5)', midiNotes: [55, 62, 69, 76], isDefault: true, custom: false },
      ],
    },
    {
      id: 'i-piano',
      name: 'Piano',
      isPrimary: false,
      tunings: [{ id: 't2', name: 'Cromático', midiNotes: [], isDefault: true, custom: false }],
    },
  ],
}

function renderScreen(over: Partial<TunerData> = {}, messages: Record<string, unknown> = es) {
  return render(
    <NextIntlClientProvider locale="es" messages={messages} timeZone="UTC">
      <TunerScreen {...data} {...over} />
    </NextIntlClientProvider>,
  )
}

const track = Object.assign(new EventTarget(), { stop: vi.fn() })
const getUserMedia = vi.fn()
let analyserFill: (b: Float32Array) => void = () => undefined
const closed = vi.fn()
class FakeAudioContext {
  sampleRate = 48000
  state = 'running'
  resume = vi.fn(async () => undefined)
  close = vi.fn(async () => {
    closed()
  })
  createAnalyser = () => ({
    fftSize: 0,
    smoothingTimeConstant: 0,
    getFloatTimeDomainData: (b: Float32Array) => analyserFill(b),
  })
  createMediaStreamSource = () => ({ connect: vi.fn() })
}

function sine(freq: number) {
  return (b: Float32Array) => {
    for (let i = 0; i < b.length; i++) b[i] = 0.5 * Math.sin((2 * Math.PI * freq * i) / 48000)
  }
}

beforeEach(() => {
  vi.useFakeTimers()
  vi.stubGlobal('AudioContext', FakeAudioContext)
  Object.defineProperty(window, 'isSecureContext', { value: true, configurable: true })
  getUserMedia.mockResolvedValue({ getTracks: () => [track], getAudioTracks: () => [track] })
  Object.defineProperty(navigator, 'mediaDevices', {
    value: { getUserMedia, enumerateDevices: async () => [{ kind: 'audioinput' }] },
    configurable: true,
  })
  Object.defineProperty(navigator, 'permissions', {
    value: { query: async () => ({ state: 'prompt' }) },
    configurable: true,
  })
  analyserFill = sine(440)
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  Reflect.deleteProperty(navigator, 'mediaDevices')
  Reflect.deleteProperty(navigator, 'permissions')
  vi.clearAllMocks()
})

async function settle() {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(10)
  })
}
async function listen() {
  renderScreen()
  await settle()
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'Activar micrófono' }))
  })
  await settle()
}
async function frames(ms: number) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms)
  })
}

describe('TunerScreen: microphone states', () => {
  it('explains before asking and does not request the microphone on load', async () => {
    renderScreen()
    await settle()
    expect(screen.getByRole('heading', { name: 'Activa el micrófono' })).toBeTruthy()
    expect(getUserMedia).not.toHaveBeenCalled()
  })

  it('insecure context: explains HTTPS and offers no button', async () => {
    Object.defineProperty(window, 'isSecureContext', { value: false, configurable: true })
    renderScreen()
    await settle()
    expect(screen.getByRole('heading', { name: 'El micrófono necesita una conexión segura' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Activar micrófono' })).toBeNull()
  })

  it('unsupported browser (no getUserMedia)', async () => {
    Object.defineProperty(navigator, 'mediaDevices', { value: undefined, configurable: true })
    renderScreen()
    await settle()
    expect(screen.getByRole('heading', { name: 'Tu navegador no admite el afinador' })).toBeTruthy()
  })

  it('permission already denied (Permissions API): shows the recovery steps without prompting', async () => {
    Object.defineProperty(navigator, 'permissions', {
      value: { query: async () => ({ state: 'denied' }) },
      configurable: true,
    })
    renderScreen()
    await settle()
    expect(screen.getByRole('heading', { name: 'El micrófono está bloqueado' })).toBeTruthy()
    expect(screen.getByText(/Cambia el permiso de micrófono a «Permitir»/)).toBeTruthy()
    expect(getUserMedia).not.toHaveBeenCalled()
  })

  it('no audio input device', async () => {
    Object.defineProperty(navigator, 'mediaDevices', {
      value: { getUserMedia, enumerateDevices: async () => [] },
      configurable: true,
    })
    renderScreen()
    await settle()
    expect(screen.getByRole('heading', { name: 'No encontramos un micrófono' })).toBeTruthy()
  })

  it.each([
    ['NotAllowedError', 'El micrófono está bloqueado'],
    ['NotFoundError', 'No encontramos un micrófono'],
    ['NotReadableError', 'El micrófono está en uso'],
    ['Weird', 'No pudimos iniciar el micrófono'],
  ])('click -> %s shows its message and a retry button', async (name, heading) => {
    getUserMedia.mockRejectedValueOnce(Object.assign(new Error('x'), { name }))
    renderScreen()
    await settle()
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Activar micrófono' }))
    })
    await settle()
    expect(screen.getByRole('heading', { name: heading })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Intentar de nuevo' })).toBeTruthy()
  })

  it('retry after a denial can succeed', async () => {
    getUserMedia.mockRejectedValueOnce(Object.assign(new Error('x'), { name: 'NotAllowedError' }))
    renderScreen()
    await settle()
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Activar micrófono' }))
    })
    await settle()
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Intentar de nuevo' }))
    })
    await settle()
    expect(screen.getByText('Micrófono activo')).toBeTruthy()
  })

  it('English catalog renders the same states', async () => {
    renderScreen({}, en)
    await settle()
    expect(screen.getByRole('heading', { name: 'Turn on the microphone' })).toBeTruthy()
  })
})

describe('TunerScreen: listening', () => {
  it('a 440 Hz tone reads A4, in tune, with the violin strings', async () => {
    await listen()
    await frames(400)
    expect(screen.getByText('Afinado', { selector: 'span' })).toBeTruthy()
    expect(screen.getByText('440.0 Hz', { exact: false })).toBeTruthy()
    expect(screen.getByRole('group', { name: 'Cuerdas' }).textContent).toContain('G3')
    expect(screen.getByRole('button', { name: 'Cuerda A4' }).getAttribute('aria-pressed')).toBe('false')
  })

  it('a sharp note shows ♯, the cents and what to do', async () => {
    analyserFill = sine(440 * 2 ** (14 / 1200))
    await listen()
    await frames(400)
    expect(screen.getByText(/♯ Alto/)).toBeTruthy()
    expect(screen.getByText('+14 cents')).toBeTruthy()
    expect(screen.getByText('Baja un poco el tono.')).toBeTruthy()
  })

  it('a flat note shows ♭', async () => {
    analyserFill = sine(440 * 2 ** (-20 / 1200))
    await listen()
    await frames(400)
    expect(screen.getByText(/♭ Bajo/)).toBeTruthy()
    expect(screen.getByText('-20 cents')).toBeTruthy()
  })

  it('honours the A4 reference: 442 Hz is in tune against A4 = 442', async () => {
    analyserFill = sine(442)
    renderScreen({ a4Hz: 442 })
    await settle()
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Activar micrófono' }))
    })
    await settle()
    await frames(400)
    expect(screen.getByText('Afinado', { selector: 'span' })).toBeTruthy()
  })

  it('uses Latin naming from preferences', async () => {
    renderScreen({ naming: 'latin' })
    await settle()
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Activar micrófono' }))
    })
    await settle()
    await frames(400)
    expect(screen.getByRole('group', { name: 'Cuerdas' }).textContent).toContain('Sol3')
    expect(screen.getByRole('button', { name: 'Cuerda La4' })).toBeTruthy()
  })

  it('silence shows the waiting prompt instead of a made-up note', async () => {
    analyserFill = (b) => b.fill(0)
    await listen()
    await frames(400)
    expect(screen.getByText('Toca una nota para empezar.')).toBeTruthy()
  })

  it('chromatic mode names any note (no strings)', async () => {
    analyserFill = sine(261.63)
    await listen()
    fireEvent.click(screen.getByRole('button', { name: 'Cromático' }))
    await frames(400)
    expect(screen.queryByRole('group', { name: 'Cuerdas' })).toBeNull()
    expect(screen.getByText('Modo cromático: detectamos cualquier nota.')).toBeTruthy()
    expect(screen.getByText('Afinado', { selector: 'span' })).toBeTruthy()
  })

  it('Detener stops every track, closes the AudioContext and returns to the explanation', async () => {
    await listen()
    fireEvent.click(screen.getByRole('button', { name: 'Detener' }))
    expect(track.stop).toHaveBeenCalledTimes(1)
    expect(closed).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('heading', { name: 'Activa el micrófono' })).toBeTruthy()
  })

  it('releases the microphone when the page unmounts', async () => {
    const view = renderScreen()
    await settle()
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Activar micrófono' }))
    })
    await settle()
    view.unmount()
    expect(track.stop).toHaveBeenCalledTimes(1)
    expect(closed).toHaveBeenCalledTimes(1)
  })

  it('releases the microphone when the tab goes to the background', async () => {
    await listen()
    Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true })
    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'))
    })
    Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true })
    expect(track.stop).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('heading', { name: 'Activa el micrófono' })).toBeTruthy()
  })

  it('a device that disappears shows its own message', async () => {
    await listen()
    await act(async () => {
      track.dispatchEvent(new Event('ended'))
    })
    expect(screen.getByRole('heading', { name: 'Se perdió la conexión con el micrófono' })).toBeTruthy()
  })
})

describe('TunerScreen: A4 and custom tunings (saved under RLS)', () => {
  it('saves a valid A4 and rejects an out-of-range one without writing', async () => {
    renderScreen()
    await settle()
    const input = screen.getByLabelText('Referencia A4')
    fireEvent.change(input, { target: { value: '500' } })
    fireEvent.blur(input)
    expect(screen.getByText('Escribe un valor entre 415 y 466 Hz.')).toBeTruthy()
    expect(db.update).not.toHaveBeenCalled()
    fireEvent.change(input, { target: { value: '442' } })
    await act(async () => {
      fireEvent.blur(input)
    })
    expect(db.update).toHaveBeenCalledWith('practice_preferences', { tuner_a4_hz: 442 })
  })

  it('validates and saves a custom tuning for the selected instrument, then selects it', async () => {
    renderScreen()
    await settle()
    fireEvent.click(screen.getByRole('button', { name: 'Personalizada' }))
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Guardar afinación' }))
    })
    expect(screen.getByText(/Escribe de 1 a 12 notas válidas/)).toBeTruthy()
    expect(db.insert).not.toHaveBeenCalled()
    fireEvent.change(screen.getByLabelText('Notas'), { target: { value: 'G3 D4 A4 F5' } })
    fireEvent.change(screen.getByLabelText('Nombre'), { target: { value: 'Mi afinación' } })
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Guardar afinación' }))
    })
    expect(db.insert).toHaveBeenCalledWith('tunings', {
      instrument_id: VIOLIN,
      owner_id: 'u1',
      name: 'Mi afinación',
      midi_notes: [55, 62, 69, 77],
      is_default: false,
    })
    expect(screen.getByText('Afinación «Mi afinación» guardada.')).toBeTruthy()
  })
})
