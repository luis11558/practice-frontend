// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { NextIntlClientProvider } from 'next-intl'
import type { ReactElement } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import es from '@/messages/es.json'

const USER = 'a0000000-0000-4000-8000-0000000000a1'

type Call = { table: string; op: string; payload?: unknown; filters: Record<string, unknown> }
const state = vi.hoisted(() => ({
  calls: [] as Call[],
  results: {} as Record<string, { data?: unknown; error?: { code?: string; message?: string } | null }>,
  rpc: vi.fn(),
  upload: vi.fn(),
  remove: vi.fn(),
}))
const router = vi.hoisted(() => ({ replace: vi.fn(), refresh: vi.fn() }))
const theme = vi.hoisted(() => ({ setTheme: vi.fn() }))

function builder(table: string) {
  const call: Call = { table, op: 'select', filters: {} }
  const result = () => state.results[`${table}.${call.op}`] ?? { data: null, error: null }
  const api: Record<string, unknown> = {
    update: (payload: unknown) => {
      call.op = 'update'
      call.payload = payload
      return api
    },
    insert: (payload: unknown) => {
      call.op = 'insert'
      call.payload = payload
      return api
    },
    select: () => api,
    eq: (column: string, value: unknown) => {
      call.filters[column] = value
      return api
    },
    single: () => {
      state.calls.push(call)
      return Promise.resolve(result())
    },
    then: (resolve: (value: unknown) => unknown) => {
      state.calls.push(call)
      return Promise.resolve(result()).then(resolve)
    },
  }
  return api
}

vi.mock('@/lib/supabase/client', () => ({
  createClient: () => ({
    from: builder,
    rpc: state.rpc,
    storage: {
      from: () => ({
        upload: state.upload,
        remove: state.remove,
        getPublicUrl: (path: string) => ({ data: { publicUrl: `http://sb/avatars/${path}` } }),
      }),
    },
  }),
}))
vi.mock('next/navigation', () => ({ useRouter: () => router }))
vi.mock('next-themes', () => ({ useTheme: () => ({ theme: 'system', setTheme: theme.setTheme }) }))
vi.mock('@/i18n/actions', () => ({ setLocale: vi.fn(() => Promise.resolve()) }))

import { ProfileForm, type ProfileFormInitial } from './profile-form'
import { PreferencesForm } from './preferences-form'
import { InstrumentsSection } from './instruments-section'

const wrap = (ui: ReactElement) => (
  <NextIntlClientProvider locale="es" messages={es}>
    {ui}
  </NextIntlClientProvider>
)

const writes = (table: string, op: string) => state.calls.filter((c) => c.table === table && c.op === op)

beforeEach(() => {
  state.calls = []
  state.results = {}
  state.rpc.mockReset()
  state.rpc.mockResolvedValue({ data: true, error: null })
  state.upload.mockReset()
  state.upload.mockResolvedValue({ data: {}, error: null })
  state.remove.mockReset()
  state.remove.mockResolvedValue({ data: [], error: null })
  router.refresh.mockReset()
  theme.setTheme.mockReset()
  URL.createObjectURL = vi.fn(() => 'blob:preview')
  URL.revokeObjectURL = vi.fn()
})
afterEach(cleanup)

const initial: ProfileFormInitial = {
  nickname: 'ana_a',
  displayName: 'Ana',
  bio: '',
  countryCode: '',
  avatarPath: null,
  avatarUrl: null,
}
const renderForm = (over: Partial<ProfileFormInitial> = {}) =>
  render(wrap(<ProfileForm userId={USER} initial={{ ...initial, ...over }} />))
const save = () => fireEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }))

describe('ProfileForm (S2 §5)', () => {
  it('saves only the granted columns for the own row, normalized', async () => {
    renderForm()
    fireEvent.change(screen.getByLabelText('Nombre'), { target: { value: ' Ana María ' } })
    fireEvent.change(screen.getByLabelText('Biografía (opcional)'), { target: { value: ' Violinista ' } })
    fireEvent.change(screen.getByLabelText('País (opcional)'), { target: { value: 'CO' } })
    save()
    await waitFor(() => expect(screen.getByText('Cambios guardados.')).toBeTruthy())
    const [call] = writes('profiles', 'update')
    expect(call?.payload).toEqual({
      nickname: 'ana_a',
      display_name: 'Ana María',
      bio: 'Violinista',
      country_code: 'CO',
    })
    expect(call?.filters).toEqual({ id: USER })
    expect(router.refresh).toHaveBeenCalled()
  })

  it('does not write while the name is empty and shows the error', () => {
    renderForm()
    fireEvent.change(screen.getByLabelText('Nombre'), { target: { value: '  ' } })
    save()
    expect(screen.getByText('Escribe tu nombre.')).toBeTruthy()
    expect(writes('profiles', 'update')).toHaveLength(0)
  })

  it('blocks a bio over 280 characters', () => {
    renderForm()
    fireEvent.change(screen.getByLabelText('Biografía (opcional)'), { target: { value: 'x'.repeat(281) } })
    expect(screen.getByText('La biografía admite hasta 280 caracteres.')).toBeTruthy()
    save()
    expect(writes('profiles', 'update')).toHaveLength(0)
  })

  it('shows a localized error when the nickname is taken (23505) and keeps the typed data', async () => {
    state.results['profiles.update'] = { error: { code: '23505', message: 'duplicate' } }
    renderForm()
    fireEvent.change(screen.getByLabelText('Nickname'), { target: { value: 'bea_b' } })
    save()
    await waitFor(() => expect(screen.getAllByText(/ya está en uso/).length).toBeGreaterThan(0))
    expect((screen.getByLabelText('Nickname') as HTMLInputElement).value).toBe('bea_b')
    expect(screen.queryByText('Cambios guardados.')).toBeNull()
  })

  it('checks availability through the RPC for a changed nickname and blocks saving when taken', async () => {
    state.rpc.mockResolvedValue({ data: false, error: null })
    renderForm()
    fireEvent.change(screen.getByLabelText('Nickname'), { target: { value: 'Bea_B' } })
    await waitFor(() => expect(state.rpc).toHaveBeenCalledWith('is_nickname_available', { p_nickname: 'bea_b' }))
    await waitFor(() => expect(screen.getByText('Ese nickname ya está en uso. Prueba con otro.')).toBeTruthy())
    save()
    expect(writes('profiles', 'update')).toHaveLength(0)
  })

  it('does not call the availability RPC for the saved nickname', async () => {
    renderForm()
    await new Promise((resolve) => setTimeout(resolve, 600))
    expect(state.rpc).not.toHaveBeenCalled()
  })

  it('rejects an invalid nickname format without a request', () => {
    renderForm()
    fireEvent.change(screen.getByLabelText('Nickname'), { target: { value: 'a b' } })
    expect(screen.getByText(/Usa de 3 a 20 caracteres/)).toBeTruthy()
    save()
    expect(writes('profiles', 'update')).toHaveLength(0)
  })
})

describe('AvatarField (bucket avatars)', () => {
  const pick = (file: File) => fireEvent.change(screen.getByLabelText('Archivo de foto'), { target: { files: [file] } })
  const file = (type: string, size: number) => new File([new Uint8Array(size)], 'f', { type })

  it('rejects a wrong type or an oversized file before any upload', () => {
    renderForm()
    pick(file('image/gif', 10))
    expect(screen.getByText(/Ese formato no es válido/)).toBeTruthy()
    pick(file('image/png', 2 * 1024 * 1024 + 1))
    expect(screen.getByText(/demasiado grande/)).toBeTruthy()
    expect(state.upload).not.toHaveBeenCalled()
    expect(screen.queryByRole('button', { name: 'Usar esta foto' })).toBeNull()
  })

  it('previews, uploads to <uid>/…, saves the path and removes the previous object', async () => {
    renderForm({ avatarPath: `${USER}/avatar-1.png`, avatarUrl: 'http://sb/avatars/old' })
    pick(file('image/webp', 1000))
    expect(screen.getByAltText('Vista previa de tu nueva foto')).toBeTruthy()
    expect(state.upload).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Usar esta foto' }))
    await waitFor(() => expect(screen.getByText('Foto actualizada.')).toBeTruthy())

    const [uploadedPath, , options] = state.upload.mock.calls[0] as [
      string,
      File,
      { upsert: boolean; contentType: string },
    ]
    expect(uploadedPath).toMatch(new RegExp(`^${USER}/avatar-\\d+\\.webp$`))
    expect(options).toMatchObject({ upsert: false, contentType: 'image/webp' })
    const [call] = writes('profiles', 'update')
    expect(call?.payload).toEqual({ avatar_path: uploadedPath })
    expect(call?.filters).toEqual({ id: USER })
    expect(state.remove).toHaveBeenCalledWith([`${USER}/avatar-1.png`])
  })

  it('cleans up the uploaded object when saving the path fails', async () => {
    state.results['profiles.update'] = { error: { code: '23514', message: 'avatar' } }
    renderForm()
    pick(file('image/png', 1000))
    fireEvent.click(screen.getByRole('button', { name: 'Usar esta foto' }))
    await waitFor(() => expect(screen.getByText('Revisa los datos: alguno no es válido.')).toBeTruthy())
    const [uploadedPath] = state.upload.mock.calls[0] as [string]
    expect(state.remove).toHaveBeenCalledWith([uploadedPath])
  })

  it('shows an error and saves nothing when the upload fails', async () => {
    state.upload.mockResolvedValue({ data: null, error: { message: 'too big' } })
    renderForm()
    pick(file('image/png', 1000))
    fireEvent.click(screen.getByRole('button', { name: 'Usar esta foto' }))
    await waitFor(() => expect(screen.getByText('No pudimos subir la foto. Inténtalo de nuevo.')).toBeTruthy())
    expect(writes('profiles', 'update')).toHaveLength(0)
  })

  it('removes the photo: path to null, then the object', async () => {
    renderForm({ avatarPath: `${USER}/avatar-1.png`, avatarUrl: 'http://sb/avatars/old' })
    fireEvent.click(screen.getByRole('button', { name: 'Quitar foto' }))
    await waitFor(() => expect(screen.getByText('Foto eliminada.')).toBeTruthy())
    expect(writes('profiles', 'update')[0]?.payload).toEqual({ avatar_path: null })
    expect(state.remove).toHaveBeenCalledWith([`${USER}/avatar-1.png`])
    expect(screen.queryByRole('button', { name: 'Quitar foto' })).toBeNull()
  })
})

describe('PreferencesForm (S2 §5)', () => {
  const settings = {
    theme: 'system',
    profileVisibility: 'private',
    statsVisibility: 'friends',
    searchable: false,
  } as const
  const preferences = { noteNaming: 'english', tunerA4Hz: 440 } as const
  const renderPrefs = () =>
    render(wrap(<PreferencesForm userId={USER} settings={settings} preferences={preferences} />))

  it('persists the chosen visibility to user_settings for the own row, one column at a time', async () => {
    renderPrefs()
    fireEvent.click(screen.getByLabelText('Solo amigos', { selector: 'input[name="profileVisibility"]' }))
    await waitFor(() => expect(screen.getByText('Guardado.')).toBeTruthy())
    const [call] = writes('user_settings', 'update')
    expect(call?.payload).toEqual({ profile_visibility: 'friends' })
    expect(call?.filters).toEqual({ user_id: USER })
  })

  it('reverts the control and shows the error when the save is rejected', async () => {
    state.results['user_settings.update'] = { error: { code: '42501', message: 'denied' } }
    renderPrefs()
    fireEvent.click(screen.getByLabelText('Público'))
    await waitFor(() => expect(screen.getByText('No tienes permiso para hacer este cambio.')).toBeTruthy())
    expect((screen.getByLabelText('Público') as HTMLInputElement).checked).toBe(false)
    expect((screen.getByLabelText('Privado') as HTMLInputElement).checked).toBe(true)
  })

  it('persists searchable, note naming and theme', async () => {
    renderPrefs()
    fireEvent.click(screen.getByLabelText('Permitir que me encuentren al buscar por nickname'))
    await waitFor(() => expect(writes('user_settings', 'update')).toHaveLength(1))
    expect(writes('user_settings', 'update')[0]?.payload).toEqual({ searchable: true })

    fireEvent.click(screen.getByRole('button', { name: 'Do Re Mi' }))
    await waitFor(() => expect(writes('practice_preferences', 'update')).toHaveLength(1))
    expect(writes('practice_preferences', 'update')[0]?.payload).toEqual({ note_naming: 'latin' })
    expect(screen.getByRole('button', { name: 'Do Re Mi' }).getAttribute('aria-pressed')).toBe('true')

    fireEvent.click(screen.getByRole('button', { name: 'Oscuro' }))
    expect(theme.setTheme).toHaveBeenCalledWith('dark')
    await waitFor(() => expect(writes('user_settings', 'update')).toHaveLength(2))
    expect(writes('user_settings', 'update')[1]?.payload).toEqual({ theme: 'dark' })
  })

  it('saves A4 on blur when valid, and refuses out-of-range values', async () => {
    renderPrefs()
    const input = screen.getByLabelText('Nota de referencia (La4)')
    fireEvent.change(input, { target: { value: '442' } })
    fireEvent.blur(input)
    await waitFor(() => expect(writes('practice_preferences', 'update')).toHaveLength(1))
    expect(writes('practice_preferences', 'update')[0]?.payload).toEqual({ tuner_a4_hz: 442 })

    fireEvent.change(input, { target: { value: '500' } })
    fireEvent.blur(input)
    expect(screen.getByText(/Escribe una frecuencia entre 415 y 466 Hz/)).toBeTruthy()
    expect(writes('practice_preferences', 'update')).toHaveLength(1)
  })
})

describe('InstrumentsSection (S2 §6)', () => {
  const items = [
    { id: 'violin', name: 'Violín', family: 'bowed_strings', sort_order: 1 },
    { id: 'viola', name: 'Viola', family: 'bowed_strings', sort_order: 2 },
    { id: 'piano', name: 'Piano', family: 'keyboards', sort_order: 3 },
  ]
  const renderInstruments = () =>
    render(
      wrap(<InstrumentsSection userId={USER} items={items} initial={{ primary: 'violin', secondary: ['viola'] }} />),
    )
  const card = (name: string) => screen.getByText(name, { selector: 'span' }).closest('li') as HTMLElement

  it('keeps Save disabled until something changes', () => {
    renderInstruments()
    expect((screen.getByRole('button', { name: 'Guardar instrumentos' }) as HTMLButtonElement).disabled).toBe(true)
  })

  it('moves the primary (never two primaries) and saves atomically through set_instruments', async () => {
    renderInstruments()
    fireEvent.click(within(card('Piano')).getByRole('button', { name: 'Principal' }))
    expect(screen.getAllByRole('button', { name: 'Principal', pressed: true })).toHaveLength(1)
    fireEvent.click(within(card('Violín')).getByRole('button', { name: 'También toco' }))
    fireEvent.click(screen.getByRole('button', { name: 'Guardar instrumentos' }))
    await waitFor(() => expect(screen.getByText('Instrumentos actualizados.')).toBeTruthy())
    expect(state.rpc).toHaveBeenCalledTimes(1)
    expect(state.rpc).toHaveBeenCalledWith('set_instruments', { p_primary: 'piano', p_secondary: ['viola', 'violin'] })
    expect(router.refresh).toHaveBeenCalled()
  })

  it('shows a localized error and keeps the selection when the RPC fails', async () => {
    state.rpc.mockResolvedValue({ data: null, error: { code: '23503', message: 'invalid instrument' } })
    renderInstruments()
    fireEvent.click(within(card('Piano')).getByRole('button', { name: 'Principal' }))
    fireEvent.click(screen.getByRole('button', { name: 'Guardar instrumentos' }))
    await waitFor(() => expect(screen.getByText('Revisa los datos: alguno no es válido.')).toBeTruthy())
    expect(within(card('Piano')).getByRole('button', { name: 'Principal' }).getAttribute('aria-pressed')).toBe('true')
  })

  it('creates a custom instrument (owned row, sorted after the catalog) that can then be selected', async () => {
    state.results['instruments.insert'] = {
      data: { id: 'kora-id', name: 'Kora', family: 'plucked_strings', sort_order: 1000 },
      error: null,
    }
    renderInstruments()
    fireEvent.change(screen.getByLabelText('Nombre del instrumento'), { target: { value: ' Kora ' } })
    fireEvent.change(screen.getByLabelText('Familia'), { target: { value: 'plucked_strings' } })
    fireEvent.click(screen.getByRole('button', { name: 'Crear instrumento' }))
    await waitFor(() => expect(screen.getByText('«Kora» se creó. Ya puedes elegirlo en la lista.')).toBeTruthy())
    expect(writes('instruments', 'insert')[0]?.payload).toEqual({
      owner_id: USER,
      family: 'plucked_strings',
      name: 'Kora',
      sort_order: 1000,
    })
    expect(within(card('Kora')).getByText('Personalizado')).toBeTruthy()

    fireEvent.click(within(card('Kora')).getByRole('button', { name: 'También toco' }))
    fireEvent.click(screen.getByRole('button', { name: 'Guardar instrumentos' }))
    await waitFor(() =>
      expect(state.rpc).toHaveBeenCalledWith('set_instruments', {
        p_primary: 'violin',
        p_secondary: ['viola', 'kora-id'],
      }),
    )
  })

  it('rejects an empty or duplicate custom name without a request', () => {
    renderInstruments()
    fireEvent.click(screen.getByRole('button', { name: 'Crear instrumento' }))
    expect(screen.getByText('Escribe el nombre del instrumento.')).toBeTruthy()
    fireEvent.change(screen.getByLabelText('Nombre del instrumento'), { target: { value: 'violin' } })
    fireEvent.click(screen.getByRole('button', { name: 'Crear instrumento' }))
    expect(screen.getByText('Ya tienes un instrumento con ese nombre.')).toBeTruthy()
    expect(writes('instruments', 'insert')).toHaveLength(0)
  })
})
