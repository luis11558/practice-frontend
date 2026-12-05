'use client'

import { Play } from 'lucide-react'
import Link from 'next/link'
import { useTranslations } from 'next-intl'
import { useId, useState } from 'react'
import { Button, buttonVariants } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  COUNTDOWN_PRESETS_MINUTES,
  MAX_TARGET_MINUTES,
  MIN_TARGET_MINUTES,
  targetSecondsFrom,
  type PracticeInstrument,
} from '@/lib/practice/instruments'
import type { Mode } from '@/lib/practice/session'
import { cn } from '@/lib/utils'
import { InstrumentSelect } from './instrument-select'

export type StartChoice = {
  instrumentId: string
  mode: Mode
  targetSeconds: number | null
  title: string
  goal: string
}

const segClass = (active: boolean) =>
  cn(
    'inline-flex min-h-11 items-center justify-center rounded-full px-4 text-sm font-semibold transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none',
    active ? 'bg-primary text-primary-foreground' : 'text-foreground hover:bg-surface-2',
  )

export function SetupPanel({
  instruments,
  defaultInstrumentId,
  defaultMode,
  defaultCountdownSeconds,
  onStart,
}: {
  instruments: readonly PracticeInstrument[]
  defaultInstrumentId: string | null
  defaultMode: Mode
  defaultCountdownSeconds: number
  onStart: (choice: StartChoice) => void
}) {
  const t = useTranslations('practice')
  const id = useId()
  const defaultMinutes = Math.round(defaultCountdownSeconds / 60)
  const startsOnPreset = (COUNTDOWN_PRESETS_MINUTES as readonly number[]).includes(defaultMinutes)

  const [instrumentId, setInstrumentId] = useState(defaultInstrumentId ?? '')
  const [mode, setMode] = useState<Mode>(defaultMode)
  const [custom, setCustom] = useState(!startsOnPreset)
  const [minutes, setMinutes] = useState(String(defaultMinutes))
  const [title, setTitle] = useState('')
  const [goal, setGoal] = useState('')

  if (instruments.length === 0) {
    return (
      <div className="mx-auto flex max-w-md flex-col items-center gap-4 py-12 text-center">
        <p className="text-text-muted">{t('setup.noInstruments')}</p>
        <Link href="/profile" className={buttonVariants()}>
          {t('setup.goToProfile')}
        </Link>
      </div>
    )
  }

  const targetSeconds = targetSecondsFrom(Number(minutes))
  const canStart = Boolean(instrumentId) && (mode === 'stopwatch' || targetSeconds !== null)

  return (
    <form
      className="mx-auto flex w-full max-w-xl flex-col gap-6"
      onSubmit={(event) => {
        event.preventDefault()
        if (!canStart) return
        onStart({ instrumentId, mode, targetSeconds: mode === 'countdown' ? targetSeconds : null, title, goal })
      }}
    >
      <h1 className="text-2xl font-semibold">{t('setup.heading')}</h1>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${id}-instrument`}>{t('setup.instrument')}</Label>
        <InstrumentSelect
          id={`${id}-instrument`}
          instruments={instruments}
          value={instrumentId}
          onChange={setInstrumentId}
        />
      </div>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 text-sm font-medium">{t('setup.mode')}</legend>
        <div className="inline-flex gap-1 self-start rounded-full border border-border bg-surface p-1">
          <button
            type="button"
            aria-pressed={mode === 'stopwatch'}
            className={segClass(mode === 'stopwatch')}
            onClick={() => setMode('stopwatch')}
          >
            {t('setup.modeFree')}
          </button>
          <button
            type="button"
            aria-pressed={mode === 'countdown'}
            className={segClass(mode === 'countdown')}
            onClick={() => setMode('countdown')}
          >
            {t('setup.modeCountdown')}
          </button>
        </div>
      </fieldset>

      {mode === 'countdown' ? (
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 text-sm font-medium">{t('setup.target')}</legend>
          <div className="flex flex-wrap gap-2">
            {COUNTDOWN_PRESETS_MINUTES.map((preset) => {
              const active = !custom && Number(minutes) === preset
              return (
                <button
                  key={preset}
                  type="button"
                  aria-pressed={active}
                  className={cn(
                    'min-h-11 rounded-full border px-4 text-sm font-semibold outline-none focus-visible:ring-2 focus-visible:ring-ring',
                    active
                      ? 'border-transparent bg-primary text-primary-foreground'
                      : 'border-border hover:bg-surface-2',
                  )}
                  onClick={() => {
                    setCustom(false)
                    setMinutes(String(preset))
                  }}
                >
                  {preset % 60 === 0 && preset >= 60
                    ? t('setup.presetHours', { hours: preset / 60 })
                    : t('setup.presetMinutes', { minutes: preset })}
                </button>
              )
            })}
            <button
              type="button"
              aria-pressed={custom}
              className={cn(
                'min-h-11 rounded-full border px-4 text-sm font-semibold outline-none focus-visible:ring-2 focus-visible:ring-ring',
                custom ? 'border-transparent bg-primary text-primary-foreground' : 'border-border hover:bg-surface-2',
              )}
              onClick={() => setCustom(true)}
            >
              {t('setup.custom')}
            </button>
          </div>
          {custom ? (
            <div className="flex max-w-[12rem] flex-col gap-1.5">
              <Label htmlFor={`${id}-minutes`}>{t('setup.customLabel')}</Label>
              <Input
                id={`${id}-minutes`}
                type="number"
                inputMode="numeric"
                min={MIN_TARGET_MINUTES}
                max={MAX_TARGET_MINUTES}
                step={1}
                value={minutes}
                aria-invalid={targetSeconds === null}
                aria-describedby={`${id}-minutes-hint`}
                onChange={(event) => setMinutes(event.target.value)}
              />
              <p id={`${id}-minutes-hint`} className="text-xs text-text-muted">
                {t('setup.customHint')}
              </p>
            </div>
          ) : null}
        </fieldset>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${id}-piece`}>{t('setup.piece')}</Label>
          <Input id={`${id}-piece`} maxLength={120} value={title} onChange={(event) => setTitle(event.target.value)} />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${id}-goal`}>{t('setup.goal')}</Label>
          <Input id={`${id}-goal`} maxLength={500} value={goal} onChange={(event) => setGoal(event.target.value)} />
        </div>
      </div>

      <Button type="submit" size="lg" disabled={!canStart} className="self-start">
        <Play aria-hidden="true" fill="currentColor" />
        {t('setup.start')}
      </Button>
    </form>
  )
}
