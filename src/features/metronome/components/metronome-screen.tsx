'use client'

import { Pause, Play, Volume2 } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { useEffect, useId, useState } from 'react'
import { Button } from '@/components/ui/button'
import { ChipGroup } from '@/components/ui/chip-group'
import { useWakeLock } from '@/features/practice/hooks'
import { StatusMessage, type Status } from '@/features/profile/components/status-message'
import { useDebouncedValue } from '@/lib/hooks/timing'
import {
  MAX_BEATS,
  MAX_BPM,
  MIN_BEATS,
  MIN_BPM,
  PRESET_SIGNATURES,
  SOUNDS,
  SUBDIVISIONS,
  clampBpm,
  defaultAccents,
  keyAction,
  nextLevel,
  tempoName,
  type Unit,
} from '@/lib/metronome/rules'
import type { MetronomeData } from '../data'
import { useMetronome, usePersistedSettings } from '../hooks'
import { BeatRow } from './beat-row'

const signatureKey = (beats: number, unit: number) => `${beats}/${unit}`

export function MetronomeScreen({ userId, settings: initial, keepScreenAwake, loadFailed }: MetronomeData) {
  const t = useTranslations('metronome')
  const id = useId()
  const { settings, update, running, position, problem, toggle, tap } = useMetronome(initial)
  const saveState = usePersistedSettings(userId, settings, initial)
  useWakeLock(running && keepScreenAwake)

  const presetKeys = PRESET_SIGNATURES.map((p) => signatureKey(p.beats, p.unit))
  const isPreset = presetKeys.includes(signatureKey(settings.beats, settings.unit))
  const [customOpen, setCustomOpen] = useState(!isPreset)
  const showCustom = customOpen || !isPreset

  // BPM text field: free typing, committed (clamped) on blur / Enter.
  const [draft, setDraft] = useState<string | null>(null)
  const commitDraft = () => {
    if (draft === null) return
    const value = Number(draft.trim().replace(',', '.'))
    if (draft.trim() !== '' && Number.isFinite(value)) update({ bpm: clampBpm(value) })
    setDraft(null)
  }

  // Keyboard: Space = start/stop, arrows = +-1 BPM, Shift = +-5.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return
      const target = event.target as HTMLElement | null
      const action = keyAction(event, {
        tag: target?.tagName ?? 'BODY',
        type: (target as HTMLInputElement | null)?.type,
      })
      if (!action) return
      event.preventDefault()
      if (action.type === 'toggle') toggle()
      else update({ bpm: settings.bpm + action.delta })
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [toggle, update, settings.bpm])

  // Screen-reader announcement of the tempo: only once it stops changing, never per beat.
  const announced = useDebouncedValue(settings.bpm, 800)

  const status: Status =
    saveState === 'error'
      ? { kind: 'error', text: t('save.error') }
      : saveState === 'saved'
        ? { kind: 'success', text: t('save.saved') }
        : null

  const stepButton = (delta: number, label: string, text: string) => (
    <Button
      type="button"
      variant="outline"
      size="icon"
      className="font-mono text-base tabular-nums"
      aria-label={label}
      onClick={() => update({ bpm: settings.bpm + delta })}
      disabled={delta < 0 ? settings.bpm <= MIN_BPM : settings.bpm >= MAX_BPM}
    >
      {text}
    </Button>
  )

  const selectClass =
    'h-11 rounded-[10px] border border-border bg-surface px-3 outline-none focus-visible:ring-2 focus-visible:ring-ring'

  return (
    <div className="flex flex-col gap-6">
      <header>
        <p className="text-sm text-text-muted">{t('eyebrow')}</p>
        <h1 className="text-2xl font-semibold">{t('title')}</h1>
        <p className="mt-1 max-w-2xl text-sm text-text-muted">{t('description')}</p>
      </header>

      {loadFailed ? (
        <p role="status" className="rounded-[10px] border border-border bg-surface-2 p-3 text-sm">
          {t('loadFailed')}
        </p>
      ) : null}
      {problem ? (
        <p role="alert" className="rounded-[10px] border border-danger/40 bg-surface p-3 text-sm">
          {t(`problem.${problem}`)}
        </p>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-[1.15fr_1fr]">
        <section
          aria-label={t('tempo.section')}
          className="flex flex-col items-center gap-5 rounded-card border border-border bg-surface p-5 shadow-card sm:p-6"
        >
          <div className="text-center">
            <div
              className="font-mono text-7xl leading-none font-semibold tracking-tight tabular-nums sm:text-8xl"
              aria-hidden="true"
            >
              {settings.bpm}
            </div>
            <p className="mt-2 text-text-muted">
              BPM · <i>{t(`tempoNames.${tempoName(settings.bpm)}`)}</i>
            </p>
            <p className="sr-only" aria-live="polite" role="status">
              {t('tempo.announce', { bpm: announced, name: t(`tempoNames.${tempoName(announced)}`) })}
            </p>
          </div>

          <div className="flex items-center gap-2">
            {stepButton(-5, t('tempo.down', { n: 5 }), '−5')}
            {stepButton(-1, t('tempo.down', { n: 1 }), '−1')}
            <button
              type="button"
              onClick={toggle}
              aria-label={running ? t('stop') : t('start')}
              aria-pressed={running}
              className="mx-2 grid size-[72px] place-items-center rounded-full bg-primary text-primary-foreground shadow-[0_8px_22px_rgb(0_191_255/0.3)] outline-none transition-transform hover:bg-capri-300 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 active:scale-95 motion-reduce:transition-none"
            >
              {running ? (
                <Pause aria-hidden="true" className="size-8" />
              ) : (
                <Play aria-hidden="true" className="size-8" />
              )}
            </button>
            {stepButton(1, t('tempo.up', { n: 1 }), '+1')}
            {stepButton(5, t('tempo.up', { n: 5 }), '+5')}
          </div>

          <div className="flex w-full flex-col gap-1">
            <label htmlFor={`${id}-bpm`} className="sr-only">
              {t('tempo.label')}
            </label>
            <input
              id={`${id}-bpm`}
              type="range"
              min={MIN_BPM}
              max={MAX_BPM}
              step={1}
              value={settings.bpm}
              onChange={(event) => update({ bpm: Number(event.target.value) })}
              className="h-11 w-full accent-[var(--capri)]"
            />
            <div className="flex justify-between font-mono text-xs text-text-muted tabular-nums">
              <span>{MIN_BPM}</span>
              <span>{MAX_BPM}</span>
            </div>
          </div>

          <div className="flex w-full flex-wrap items-center gap-3">
            <Button type="button" variant="outline" className="flex-1" onClick={tap}>
              {t('tap')}
            </Button>
            <div className="flex items-center gap-2">
              <label htmlFor={`${id}-bpm-field`} className="text-sm text-text-muted">
                {t('tempo.exact')}
              </label>
              <input
                id={`${id}-bpm-field`}
                inputMode="numeric"
                autoComplete="off"
                value={draft ?? String(settings.bpm)}
                onChange={(event) => setDraft(event.target.value.replace(/[^\d.,]/g, '').slice(0, 5))}
                onBlur={commitDraft}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') commitDraft()
                }}
                className="h-11 w-20 rounded-[10px] border border-border bg-surface px-3 text-center font-mono text-base tabular-nums outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
            </div>
          </div>

          <BeatRow
            accents={settings.accents}
            subdivision={settings.subdivision}
            position={position}
            onCycle={(beat) =>
              update({ accents: settings.accents.map((level, i) => (i === beat ? nextLevel(level) : level)) })
            }
          />
          <p className="text-center text-xs text-text-muted">{t('beats.hint')}</p>
          <p className="text-center text-xs text-text-muted">{t('keys')}</p>
        </section>

        <section
          aria-label={t('options.section')}
          className="flex flex-col gap-5 rounded-card border border-border bg-surface p-5 shadow-card"
        >
          <div className="flex flex-col gap-2">
            <span className="text-sm font-medium">{t('signature.label')}</span>
            <ChipGroup
              label={t('signature.label')}
              value={showCustom ? 'custom' : signatureKey(settings.beats, settings.unit)}
              options={[
                ...PRESET_SIGNATURES.map((p) => ({
                  value: signatureKey(p.beats, p.unit),
                  label: signatureKey(p.beats, p.unit),
                })),
                { value: 'custom', label: t('signature.other') },
              ]}
              onChange={(value) => {
                if (value === 'custom') return setCustomOpen(true)
                const preset = PRESET_SIGNATURES.find((p) => signatureKey(p.beats, p.unit) === value)
                if (!preset) return
                setCustomOpen(false)
                update({ beats: preset.beats, unit: preset.unit, accents: defaultAccents(preset.beats, preset.unit) })
              }}
            />
            {showCustom ? (
              <div className="flex flex-wrap items-center gap-3">
                <label className="flex items-center gap-2 text-sm">
                  {t('signature.beats')}
                  <select
                    value={settings.beats}
                    onChange={(event) => {
                      const beats = Number(event.target.value)
                      update({ beats, accents: defaultAccents(beats, settings.unit) })
                    }}
                    className={selectClass}
                  >
                    {Array.from({ length: MAX_BEATS - MIN_BEATS + 1 }, (_, i) => MIN_BEATS + i).map((n) => (
                      <option key={n} value={n}>
                        {n}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="flex items-center gap-2 text-sm">
                  {t('signature.unit')}
                  <select
                    value={settings.unit}
                    onChange={(event) => {
                      const unit: Unit = event.target.value === '8' ? 8 : 4
                      update({ unit, accents: defaultAccents(settings.beats, unit) })
                    }}
                    className={selectClass}
                  >
                    <option value={4}>4</option>
                    <option value={8}>8</option>
                  </select>
                </label>
              </div>
            ) : null}
          </div>

          <div className="flex flex-col gap-2">
            <span className="text-sm font-medium">{t('subdivision.label')}</span>
            <ChipGroup
              label={t('subdivision.label')}
              value={settings.subdivision}
              options={SUBDIVISIONS.map((value) => ({ value, label: t(`subdivision.${value}`) }))}
              onChange={(subdivision) => update({ subdivision })}
            />
          </div>

          <div className="flex flex-col gap-2">
            <span className="text-sm font-medium">{t('sound.label')}</span>
            <ChipGroup
              label={t('sound.label')}
              value={settings.sound}
              options={SOUNDS.map((value) => ({ value, label: t(`sound.${value}`) }))}
              onChange={(sound) => update({ sound })}
            />
          </div>

          <div className="flex flex-col gap-1">
            <label htmlFor={`${id}-vol`} className="flex justify-between text-sm font-medium">
              {t('volume')}
              <span className="font-mono text-text-muted tabular-nums">{settings.volume} %</span>
            </label>
            <div className="flex items-center gap-3">
              <Volume2 aria-hidden="true" className="size-5 shrink-0 text-text-muted" />
              <input
                id={`${id}-vol`}
                type="range"
                min={0}
                max={100}
                step={1}
                value={settings.volume}
                onChange={(event) => update({ volume: Number(event.target.value) })}
                className="h-11 w-full accent-[var(--capri)]"
              />
            </div>
          </div>

          <p className="text-xs text-text-muted">{t('silentHint')}</p>
          <StatusMessage status={status} />
        </section>
      </div>
    </div>
  )
}
