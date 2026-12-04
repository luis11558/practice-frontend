'use client'

import { Check } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { useId, useRef, useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/button'
import { ChipGroup } from '@/components/ui/chip-group'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useWakeLock } from '@/features/practice/hooks'
import { StatusMessage, type Status } from '@/features/profile/components/status-message'
import { useThrottledValue } from '@/lib/hooks/timing'
import { mapProfileError, parseA4 } from '@/lib/profile/rules'
import { createClient } from '@/lib/supabase/client'
import {
  chromaticReading,
  formatCents,
  nearestString,
  noteLabel,
  noteName,
  octaveOf,
  readingAgainst,
  tuneState,
  type NoteReading,
} from '@/lib/tuner/notes'
import { parseNoteList } from '@/lib/tuner/notes'
import { trackInTune, type InTuneTrack } from '@/lib/tuner/stabilizer'
import {
  parseTuningRow,
  sortTunings,
  validateCustomTuning,
  type CustomTuningError,
  type Tuning,
} from '@/lib/tuner/tunings'
import { cn } from '@/lib/utils'
import type { TunerData, TunerInstrument } from '../data'
import { useTuner, type Heard } from '../hooks'
import { TunerGauge } from './gauge'
import { MicPanel } from './mic-panel'

type Mode = 'instrument' | 'chromatic' | 'custom'

export function TunerScreen({
  userId,
  a4Hz,
  naming,
  keepScreenAwake,
  instruments: initialInstruments,
  loadFailed,
}: TunerData) {
  const t = useTranslations('tuner')
  const id = useId()
  const [a4, setA4] = useState(a4Hz)
  const [a4Text, setA4Text] = useState(String(a4Hz))
  const [a4Invalid, setA4Invalid] = useState(false)
  const [instruments, setInstruments] = useState<TunerInstrument[]>(initialInstruments)
  const hasGuided = instruments.some((i) => i.tunings.some((tuning) => tuning.midiNotes.length > 0))
  const [mode, setMode] = useState<Mode>(hasGuided ? 'instrument' : 'chromatic')
  const [instrumentId, setInstrumentId] = useState(
    (instruments.find((i) => i.tunings.some((tuning) => tuning.midiNotes.length > 0)) ?? instruments[0])?.id ?? '',
  )
  const instrument = instruments.find((i) => i.id === instrumentId) ?? null
  const [tuningId, setTuningId] = useState<string | null>(null)
  const tuning: Tuning | null =
    instrument?.tunings.find((x) => x.id === tuningId) ??
    instrument?.tunings.find((x) => x.isDefault && x.midiNotes.length > 0) ??
    instrument?.tunings.find((x) => x.midiNotes.length > 0) ??
    null
  const [fixed, setFixed] = useState<number | null>(null)
  const [customName, setCustomName] = useState('')
  const [customNotes, setCustomNotes] = useState('')
  const [customErrors, setCustomErrors] = useState<CustomTuningError[]>([])
  const [status, setStatus] = useState<Status>(null)

  // Strings that held in tune for a moment (per tuning, reset when the tuning changes).
  const [done, setDone] = useState<ReadonlySet<number>>(new Set())
  const track = useRef<InTuneTrack>({ since: null, done: false })
  const trackedIndex = useRef<number | null>(null)

  // The notes the tuner aims at: the chosen tuning, the typed custom notes, or none (chromatic).
  const customList = mode === 'custom' ? parseNoteList(customNotes) : null
  const targets: readonly number[] =
    mode === 'instrument' ? (tuning?.midiNotes ?? []) : mode === 'custom' ? (customList ?? []) : []

  const resolve = (frequency: number): NoteReading & { index: number | null } => {
    if (targets.length === 0) return { ...chromaticReading(frequency, a4), index: null }
    const index = fixed !== null && fixed < targets.length ? fixed : nearestString(frequency, targets, a4)
    return { ...readingAgainst(frequency, targets[index] ?? 0, a4), index }
  }

  const onHeard = (heard: Heard | null) => {
    if (!heard || heard.stale) return
    const reading = resolve(heard.frequency)
    if (reading.index === null) return
    if (trackedIndex.current !== reading.index) {
      trackedIndex.current = reading.index
      track.current = { since: null, done: false }
    }
    const next = trackInTune(track.current, tuneState(reading.cents) === 'in-tune', heard.at)
    const wasDone = track.current.done
    track.current = next
    if (next.done && !wasDone) setDone((current) => new Set(current).add(reading.index!))
  }

  const { phase, heard, start, stop } = useTuner(onHeard)
  useWakeLock(phase === 'listening' && keepScreenAwake)

  const reading = heard ? resolve(heard.frequency) : null
  const state = reading ? tuneState(reading.cents) : null
  const stateText = state ? t(`state.${state}`) : ''
  const spoken = useThrottledValue(
    reading && !heard?.stale ? `${noteLabel(reading.midi, naming)}, ${stateText}, ${formatCents(reading.cents)}` : '',
    1500,
  )

  function resetTracking() {
    setDone(new Set())
    track.current = { since: null, done: false }
    trackedIndex.current = null
    setFixed(null)
  }

  async function commitA4(event?: FormEvent) {
    event?.preventDefault()
    const hz = parseA4(a4Text)
    if (hz === null) {
      setA4Invalid(true)
      return
    }
    setA4Invalid(false)
    setA4(hz)
    setA4Text(String(hz))
    if (hz === a4Hz) return
    try {
      const { error } = await createClient()
        .from('practice_preferences')
        .update({ tuner_a4_hz: hz })
        .eq('user_id', userId)
      setStatus(
        error
          ? { kind: 'error', text: t(`errors.${mapProfileError(error)}`) }
          : { kind: 'success', text: t('a4.saved') },
      )
    } catch {
      setStatus({ kind: 'error', text: t('errors.generic') })
    }
  }

  async function saveCustom() {
    const result = validateCustomTuning(customName, customNotes)
    if (!result.ok) return setCustomErrors(result.errors)
    setCustomErrors([])
    if (!instrument) return setStatus({ kind: 'error', text: t('custom.needInstrument') })
    try {
      const { data, error } = await createClient()
        .from('tunings')
        .insert({
          instrument_id: instrument.id,
          owner_id: userId,
          name: result.name,
          midi_notes: result.midiNotes,
          is_default: false,
        })
        .select('id, instrument_id, owner_id, name, midi_notes, is_default')
        .single()
      if (error) {
        setStatus({
          kind: 'error',
          text: error.code === '23505' ? t('custom.duplicate') : t(`errors.${mapProfileError(error)}`),
        })
        return
      }
      const saved = parseTuningRow(data, userId)
      if (!saved) return setStatus({ kind: 'error', text: t('errors.generic') })
      const entry: Tuning = {
        id: saved.id,
        name: saved.name,
        midiNotes: saved.midiNotes,
        isDefault: saved.isDefault,
        custom: saved.custom,
      }
      setInstruments((all) =>
        all.map((i) => (i.id === instrument.id ? { ...i, tunings: sortTunings([...i.tunings, entry]) } : i)),
      )
      setTuningId(entry.id)
      setMode('instrument')
      resetTracking()
      setCustomName('')
      setCustomNotes('')
      setStatus({ kind: 'success', text: t('custom.saved', { name: entry.name }) })
    } catch {
      setStatus({ kind: 'error', text: t('errors.generic') })
    }
  }

  async function deleteCustom(target: Tuning) {
    if (!instrument) return
    try {
      const { error } = await createClient().from('tunings').delete().eq('id', target.id)
      if (error) return setStatus({ kind: 'error', text: t(`errors.${mapProfileError(error)}`) })
      setInstruments((all) =>
        all.map((i) => (i.id === instrument.id ? { ...i, tunings: i.tunings.filter((x) => x.id !== target.id) } : i)),
      )
      setTuningId(null)
      resetTracking()
      setStatus({ kind: 'success', text: t('custom.deleted') })
    } catch {
      setStatus({ kind: 'error', text: t('errors.generic') })
    }
  }

  const listening = phase === 'listening'
  const selectClass =
    'h-11 rounded-[10px] border border-border bg-surface px-3 text-base text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring'
  const guided = targets.length > 0

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm text-text-muted">{t('eyebrow')}</p>
          <h1 className="text-2xl font-semibold">{t('title')}</h1>
          <p className="mt-1 max-w-2xl text-sm text-text-muted">{t('description')}</p>
        </div>
        {listening ? (
          <p role="status" className="flex items-center gap-2 rounded-full bg-surface-2 px-3 py-1.5 text-sm">
            <span aria-hidden="true" className="size-2 rounded-full bg-success" />
            {t('mic.active')}
            <button
              type="button"
              onClick={stop}
              className="min-h-11 rounded-md px-2 font-semibold text-capri-dark underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
            >
              {t('mic.stop')}
            </button>
          </p>
        ) : null}
      </header>

      {loadFailed ? (
        <p role="status" className="rounded-[10px] border border-border bg-surface-2 p-3 text-sm">
          {t('loadFailed')}
        </p>
      ) : null}

      <div className="flex flex-wrap items-end gap-3">
        <div className="flex flex-col gap-1.5">
          <span className="text-sm text-text-muted" id={`${id}-mode`}>
            {t('mode.label')}
          </span>
          <ChipGroup<Mode>
            label={t('mode.label')}
            value={mode}
            options={[
              { value: 'instrument', label: t('mode.instrument') },
              { value: 'chromatic', label: t('mode.chromatic') },
              { value: 'custom', label: t('mode.custom') },
            ]}
            onChange={(next) => {
              setMode(next)
              resetTracking()
            }}
          />
        </div>

        {mode === 'instrument' ? (
          instruments.length > 0 ? (
            <>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor={`${id}-instrument`}>{t('instrument.label')}</Label>
                <select
                  id={`${id}-instrument`}
                  value={instrumentId}
                  onChange={(event) => {
                    setInstrumentId(event.target.value)
                    setTuningId(null)
                    resetTracking()
                  }}
                  className={selectClass}
                >
                  {instruments.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name}
                    </option>
                  ))}
                </select>
              </div>
              {instrument && instrument.tunings.length > 0 ? (
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor={`${id}-tuning`}>{t('instrument.tuning')}</Label>
                  <select
                    id={`${id}-tuning`}
                    value={tuning?.id ?? ''}
                    onChange={(event) => {
                      setTuningId(event.target.value)
                      resetTracking()
                    }}
                    className={selectClass}
                  >
                    {instrument.tunings.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.custom ? t('instrument.customTag', { name: item.name }) : item.name}
                      </option>
                    ))}
                  </select>
                </div>
              ) : null}
              {tuning?.custom ? (
                <Button type="button" variant="outline" onClick={() => void deleteCustom(tuning)}>
                  {t('custom.delete')}
                </Button>
              ) : null}
            </>
          ) : (
            <p className="text-sm text-text-muted">{t('instrument.none')}</p>
          )
        ) : null}

        <form onSubmit={(event) => void commitA4(event)} noValidate className="ml-auto flex flex-col gap-1.5">
          <Label htmlFor={`${id}-a4`}>{t('a4.label')}</Label>
          <div className="flex items-center gap-2">
            <Input
              id={`${id}-a4`}
              inputMode="decimal"
              className="w-24 font-mono tabular-nums"
              value={a4Text}
              aria-invalid={a4Invalid}
              aria-describedby={`${id}-a4-help`}
              onChange={(event) => {
                setA4Text(event.target.value)
                setA4Invalid(false)
              }}
              onBlur={() => void commitA4()}
            />
            <span className="text-sm text-text-muted">Hz</span>
          </div>
          <p id={`${id}-a4-help`} className={a4Invalid ? 'text-sm text-danger' : 'text-sm text-text-muted'}>
            {a4Invalid ? t('a4.invalid') : t('a4.hint')}
          </p>
        </form>
      </div>

      {mode === 'custom' ? (
        <section
          aria-label={t('custom.section')}
          className="flex flex-col gap-3 rounded-card border border-border bg-surface p-4 shadow-card"
        >
          <p className="text-sm text-text-muted">{t('custom.help')}</p>
          <div className="flex flex-wrap items-start gap-3">
            <div className="flex min-w-48 flex-1 flex-col gap-1.5">
              <Label htmlFor={`${id}-notes`}>{t('custom.notes')}</Label>
              <Input
                id={`${id}-notes`}
                value={customNotes}
                placeholder="D2 A2 D3 G3 B3 E4"
                autoComplete="off"
                aria-invalid={customErrors.includes('notes')}
                onChange={(event) => {
                  setCustomNotes(event.target.value)
                  setCustomErrors([])
                  resetTracking()
                }}
              />
              {customErrors.includes('notes') ? (
                <p className="text-sm text-danger">{t('custom.notesInvalid')}</p>
              ) : null}
            </div>
            <div className="flex min-w-40 flex-1 flex-col gap-1.5">
              <Label htmlFor={`${id}-name`}>{t('custom.name')}</Label>
              <Input
                id={`${id}-name`}
                value={customName}
                maxLength={60}
                placeholder="Drop D"
                autoComplete="off"
                aria-invalid={customErrors.includes('name')}
                onChange={(event) => {
                  setCustomName(event.target.value)
                  setCustomErrors([])
                }}
              />
              {customErrors.includes('name') ? <p className="text-sm text-danger">{t('custom.nameInvalid')}</p> : null}
            </div>
            <Button type="button" className="mt-[1.625rem]" onClick={() => void saveCustom()} disabled={!instrument}>
              {t('custom.save')}
            </Button>
          </div>
          {!instrument ? <p className="text-sm text-text-muted">{t('custom.needInstrument')}</p> : null}
        </section>
      ) : null}

      {!listening ? (
        <MicPanel phase={phase} onStart={() => void start()} />
      ) : (
        <section
          aria-label={t('reading.section')}
          className="flex flex-col items-center gap-3 rounded-card border border-border bg-surface p-5 shadow-card sm:p-6"
        >
          <TunerGauge cents={reading?.cents ?? null} state={state} active={reading !== null && !heard?.stale} />
          <div
            className={cn('-mt-2 text-center font-semibold tabular-nums', heard?.stale && 'opacity-50')}
            aria-hidden="true"
          >
            {reading ? (
              <span className="text-6xl sm:text-7xl">
                {noteName(reading.midi, naming)}
                <sub className="text-3xl">{octaveOf(reading.midi)}</sub>
              </span>
            ) : (
              <span className="text-6xl text-text-muted sm:text-7xl">–</span>
            )}
          </div>
          <p className="sr-only" role="status" aria-live="polite">
            {spoken}
          </p>

          {reading && state ? (
            <div
              className={cn('flex flex-wrap items-center justify-center gap-x-4 gap-y-2', heard?.stale && 'opacity-50')}
            >
              <span
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-sm font-semibold',
                  state === 'in-tune' ? 'bg-capri text-capri-ink' : 'bg-warning/20 text-foreground',
                )}
              >
                {state === 'in-tune' ? <Check aria-hidden="true" className="size-4" /> : null}
                {state === 'in-tune' ? t('state.in-tune') : `${state === 'sharp' ? '♯' : '♭'} ${stateText}`}
              </span>
              <span className="font-mono text-sm tabular-nums">
                {t('cents', { value: formatCents(reading.cents) })}
              </span>
              <span className="font-mono text-sm text-text-muted tabular-nums">
                {t('hz', { value: reading.frequency.toFixed(1) })}
                {guided ? ` · ${t('target', { value: reading.targetHz.toFixed(1) })}` : null}
              </span>
            </div>
          ) : (
            <p className="text-sm text-text-muted">{t('reading.waiting')}</p>
          )}
          {state && state !== 'in-tune' ? (
            <p className="text-sm">{state === 'sharp' ? t('hint.lower') : t('hint.raise')}</p>
          ) : null}

          {guided ? (
            <div role="group" aria-label={t('strings.group')} className="mt-2 flex flex-wrap justify-center gap-2">
              {targets.map((midi, index) => {
                const label = noteLabel(midi, naming)
                const isDone = done.has(index)
                return (
                  <button
                    key={`${index}-${midi}`}
                    type="button"
                    aria-pressed={fixed === index}
                    aria-label={isDone ? t('strings.doneLabel', { note: label }) : t('strings.label', { note: label })}
                    onClick={() => setFixed(fixed === index ? null : index)}
                    className={cn(
                      'min-h-11 min-w-14 rounded-[10px] border border-border bg-surface px-3 font-mono text-sm font-semibold outline-none hover:bg-surface-2 focus-visible:ring-2 focus-visible:ring-ring',
                      fixed === index && 'border-capri bg-capri-50',
                      isDone && 'text-capri-dark',
                    )}
                  >
                    {label}
                    {isDone ? ' ✓' : ''}
                  </button>
                )
              })}
              <button
                type="button"
                aria-pressed={fixed === null}
                onClick={() => setFixed(null)}
                className={cn(
                  'min-h-11 rounded-[10px] border border-border bg-surface px-3 text-sm font-semibold outline-none hover:bg-surface-2 focus-visible:ring-2 focus-visible:ring-ring',
                  fixed === null && 'border-capri bg-capri-50',
                )}
              >
                {t('strings.auto')}
              </button>
            </div>
          ) : null}
          <p className="text-xs text-text-muted">{guided ? t('strings.hint') : t('reading.chromaticHint')}</p>
        </section>
      )}
      <StatusMessage status={status} />
    </div>
  )
}
