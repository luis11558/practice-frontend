'use client'

import { ArrowLeft, Check } from 'lucide-react'
import { useFormatter, useTranslations } from 'next-intl'
import { useEffect, useId, useRef, useState, type CSSProperties } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { ApiError } from '@/lib/api/errors'
import {
  adjustSavedSeconds,
  buildCreatePayload,
  MAX_SAVED_SECONDS,
  type CreateSessionBody,
} from '@/lib/practice/payload'
import {
  elapsedMs,
  FOCUS_LEVELS,
  formatClock,
  MOODS,
  reopen,
  type ActiveSession,
  type Focus,
  type Mood,
} from '@/lib/practice/session'
import { cn } from '@/lib/utils'
import { MoodFace } from './mood-face'

export type SaveOutcome = { ok: true; durationSeconds: number } | { ok: false; error: unknown }

type ErrorKind = 'network' | 'unauthorized' | 'future' | 'instrument' | 'invalid' | 'generic'

function errorKind(error: unknown): ErrorKind {
  if (!(error instanceof ApiError)) return 'generic'
  if (error.code === 'NETWORK_ERROR') return 'network'
  if (error.status === 401) return 'unauthorized'
  if (error.code === 'SESSION_IN_FUTURE') return 'future'
  if (error.code === 'INSTRUMENT_NOT_ALLOWED') return 'instrument'
  if (error.status === 422) return 'invalid'
  return 'generic'
}

const optionBase =
  'flex min-h-11 flex-col items-center justify-center gap-1 rounded-xl border border-border bg-surface p-2 text-center text-sm transition-colors peer-checked:border-2 peer-checked:font-semibold peer-focus-visible:ring-2 peer-focus-visible:ring-ring hover:bg-surface-2 motion-reduce:transition-none'

export function SummaryView({
  session,
  instrumentName,
  commit,
  onSave,
}: {
  session: ActiveSession
  instrumentName: string
  commit: (next: ActiveSession | null) => void
  onSave: (body: CreateSessionBody) => Promise<SaveOutcome>
}) {
  const t = useTranslations('practice')
  const format = useFormatter()
  const id = useId()
  const headingRef = useRef<HTMLHeadingElement>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<ErrorKind | null>(null)
  const [confirmDiscard, setConfirmDiscard] = useState(false)

  useEffect(() => {
    headingRef.current?.focus()
  }, [])

  const endedAt = session.segments.at(-1)?.end ?? session.lastPersistedAt
  const measured = Math.floor(elapsedMs(session, endedAt) / 1000)
  const saved = session.savedSeconds ?? measured
  const adjusted = saved !== measured
  const startedAt = session.segments[0]?.start ?? endedAt
  const target = session.targetSeconds

  const set = (patch: Partial<ActiveSession>) => commit({ ...session, ...patch })
  const setSaved = (seconds: number) => set({ savedSeconds: Math.min(MAX_SAVED_SECONDS, Math.max(1, seconds)) })

  const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone
  const dateLine = `${format.dateTime(new Date(startedAt), { weekday: 'long', day: 'numeric', month: 'long' })} · ${instrumentName}`

  async function save() {
    setSaving(true)
    setError(null)
    const outcome = await onSave(buildCreatePayload(session, timezone))
    if (!outcome.ok) {
      setError(errorKind(outcome.error))
      setSaving(false)
    }
  }

  const clearButton = (visible: boolean, onClear: () => void) =>
    visible ? (
      <button type="button" className="min-h-11 px-2 text-xs text-text-muted underline" onClick={onClear}>
        {t('summary.clear')}
      </button>
    ) : null

  return (
    <section
      aria-labelledby={`${id}-title`}
      className="mx-auto flex w-full max-w-2xl flex-col gap-5 rounded-card border border-border bg-surface p-5 shadow-card sm:p-6"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs text-text-muted">{dateLine}</p>
          <h1
            id={`${id}-title`}
            ref={headingRef}
            tabIndex={-1}
            className="mt-1 text-xl font-semibold text-balance outline-none sm:text-2xl"
          >
            {session.title.trim() ? t('summary.titleWithPiece', { piece: session.title.trim() }) : t('summary.title')}
          </h1>
        </div>
        <Button
          variant="outline"
          size="icon"
          aria-label={t('summary.back')}
          disabled={saving}
          onClick={() => commit(reopen(session))}
        >
          <ArrowLeft aria-hidden="true" />
        </Button>
      </div>

      <div className="flex items-stretch gap-3 rounded-card border border-border bg-background p-4">
        <div className="min-w-0 flex-1">
          <p className="text-xs text-text-muted">{t('summary.duration')}</p>
          <p data-testid="saved-duration" className="mt-1 font-mono text-3xl font-semibold tabular-nums sm:text-4xl">
            {formatClock(saved)}
          </p>
          <p className="mt-2 text-xs text-text-muted">
            {t('summary.measured', { time: formatClock(measured) })}
            {adjusted ? (
              <span className="ml-2 inline-flex items-center rounded-full bg-accent px-2 py-0.5 font-semibold text-capri-dark">
                {t('summary.adjusted')}
              </span>
            ) : null}
          </p>
          <p className="text-xs text-text-muted">{t('summary.adjustable')}</p>
        </div>
        <div className="flex flex-col gap-1.5">
          <Button
            variant="outline"
            size="icon"
            aria-label={t('summary.plus5')}
            disabled={saving}
            onClick={() => setSaved(adjustSavedSeconds(saved, 5))}
          >
            +5
          </Button>
          <Button
            variant="outline"
            size="icon"
            aria-label={t('summary.minus5')}
            disabled={saving}
            onClick={() => setSaved(adjustSavedSeconds(saved, -5))}
          >
            −5
          </Button>
        </div>
      </div>

      <div className="flex flex-wrap items-end gap-3">
        <div className="flex w-32 flex-col gap-1.5">
          <Label htmlFor={`${id}-minutes`}>{t('summary.minutes')}</Label>
          <Input
            id={`${id}-minutes`}
            type="number"
            inputMode="numeric"
            min={1}
            max={MAX_SAVED_SECONDS / 60}
            step={1}
            value={Math.round(saved / 60)}
            disabled={saving}
            onChange={(event) => {
              const minutes = Number(event.target.value)
              if (Number.isFinite(minutes) && minutes >= 1) setSaved(Math.round(minutes) * 60)
            }}
          />
        </div>
        {adjusted ? (
          <Button variant="ghost" disabled={saving} onClick={() => set({ savedSeconds: null })}>
            {t('summary.reset')}
          </Button>
        ) : null}
      </div>
      {saved < 60 ? <p className="text-sm text-text-muted">{t('summary.shortSession')}</p> : null}

      <dl className="grid grid-cols-2 gap-3">
        <div className="rounded-card border border-border p-3">
          <dt className="text-xs text-text-muted">{t('summary.start')}</dt>
          <dd className="font-mono text-sm font-semibold">
            {format.dateTime(new Date(startedAt), { timeStyle: 'short' })}
          </dd>
        </div>
        <div className="rounded-card border border-border p-3">
          <dt className="text-xs text-text-muted">{t('summary.goal')}</dt>
          <dd className="text-sm font-semibold">
            {target === null
              ? t('summary.goalNone')
              : t(measured >= target ? 'summary.goalMet' : 'summary.goalNotMet', { minutes: Math.round(target / 60) })}
          </dd>
        </div>
      </dl>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 flex w-full items-center justify-between text-sm font-medium">
          {t('summary.mood')}
          {clearButton(session.mood !== null, () => set({ mood: null }))}
        </legend>
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
          {MOODS.map((mood: Mood) => (
            <label key={mood} className="relative block" style={{ '--c': `var(--mood-${mood})` } as CSSProperties}>
              <input
                type="radio"
                name={`${id}-mood`}
                className="peer sr-only"
                checked={session.mood === mood}
                disabled={saving}
                onChange={() => set({ mood })}
              />
              <span
                className={cn(
                  optionBase,
                  'peer-checked:border-(--c) peer-checked:bg-[color-mix(in_srgb,var(--c)_14%,transparent)]',
                )}
              >
                <MoodFace mood={mood} className="text-(--c)" />
                {t(`moods.${mood}`)}
                {session.mood === mood ? <Check aria-hidden="true" className="size-3.5" /> : null}
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 flex w-full items-center justify-between text-sm font-medium">
          {t('summary.focus')}
          {clearButton(session.focus !== null, () => set({ focus: null }))}
        </legend>
        <div className="grid grid-cols-5 gap-2">
          {FOCUS_LEVELS.map((level: Focus) => (
            <label key={level} className="relative block">
              <input
                type="radio"
                name={`${id}-focus`}
                className="peer sr-only"
                checked={session.focus === level}
                disabled={saving}
                onChange={() => set({ focus: level })}
              />
              <span className={cn(optionBase, 'peer-checked:border-primary peer-checked:bg-accent')}>
                <b className="text-base">{level}</b>
                <span className="text-xs leading-tight">{t(`focusLevels.${level}`)}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${id}-notes`}>{t('summary.notes')}</Label>
        <textarea
          id={`${id}-notes`}
          rows={3}
          maxLength={5000}
          value={session.notes}
          disabled={saving}
          aria-describedby={`${id}-notes-hint`}
          onChange={(event) => set({ notes: event.target.value })}
          className="w-full resize-none rounded-[10px] border border-border bg-surface px-3 py-2 text-base outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/60 md:text-sm"
        />
        <p id={`${id}-notes-hint`} className="text-xs text-text-muted">
          {t('summary.notesHint')}
        </p>
      </div>

      <div role="alert" className="min-h-5">
        {error ? <p className="text-sm text-foreground">{t(`errors.${error}`)}</p> : null}
      </div>

      {confirmDiscard ? (
        <div
          role="alertdialog"
          aria-label={t('summary.discard')}
          className="flex flex-col gap-3 rounded-card border border-border bg-background p-4"
        >
          <p className="text-sm">{t('summary.discardConfirm')}</p>
          <div className="flex flex-wrap gap-2">
            <Button variant="destructive" onClick={() => commit(null)}>
              {t('summary.discardYes')}
            </Button>
            <Button variant="outline" onClick={() => setConfirmDiscard(false)}>
              {t('summary.discardNo')}
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <Button variant="ghost" disabled={saving} className="text-danger" onClick={() => setConfirmDiscard(true)}>
            {t('summary.discard')}
          </Button>
          <Button size="lg" disabled={saving} onClick={() => void save()}>
            {saving ? t('summary.saving') : t('summary.save')}
          </Button>
        </div>
      )}
    </section>
  )
}
