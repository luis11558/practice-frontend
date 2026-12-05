'use client'

import { Gauge, Music2, Pause, Play, Square, X } from 'lucide-react'
import Link from 'next/link'
import { useFormatter, useTranslations } from 'next-intl'
import { useEffect, useId, useMemo, useState } from 'react'
import { Button, buttonVariants } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { notifyGoal, playGoalAlert } from '@/lib/practice/alert'
import type { PracticeInstrument } from '@/lib/practice/instruments'
import {
  announcementFor,
  continuousRunMs,
  countdownView,
  detectClockJump,
  elapsedSeconds,
  finish,
  formatClock,
  LONG_RUN_MS,
  pause,
  resume,
  splitRun,
  targetReachedAt,
  type ActiveSession,
  type Announcement,
} from '@/lib/practice/session'
import { useBeforeUnloadGuard, useNow, useWakeLock } from '../hooks'
import { InstrumentSelect } from './instrument-select'
import { TimerRing } from './timer-ring'

const PERSIST_EVERY_MS = 10_000
/** A goal reached longer ago than this (screen locked, tab asleep) is shown, not beeped. */
const ALERT_WINDOW_MS = 15_000

export function TimerView({
  session,
  instruments,
  keepScreenAwake,
  commit,
}: {
  session: ActiveSession
  instruments: readonly PracticeInstrument[]
  keepScreenAwake: boolean
  commit: (next: ActiveSession | null) => void
}) {
  const t = useTranslations('practice')
  const format = useFormatter()
  const id = useId()
  const running = session.status === 'running'
  const now = useNow(running)
  const [clockJumped, setClockJumped] = useState(false)

  useBeforeUnloadGuard(running)
  useWakeLock(running && keepScreenAwake)

  // Save the state every 10 s and whenever the page may go away; also catches a clock that jumped backwards.
  useEffect(() => {
    if (!running) return
    const persist = () => {
      const jumped = detectClockJump(session, Date.now())
      if (jumped) {
        commit(jumped)
        setClockJumped(true)
      } else {
        commit(session)
      }
    }
    const interval = window.setInterval(persist, PERSIST_EVERY_MS)
    document.addEventListener('visibilitychange', persist)
    window.addEventListener('pagehide', persist)
    return () => {
      window.clearInterval(interval)
      document.removeEventListener('visibilitychange', persist)
      window.removeEventListener('pagehide', persist)
    }
  }, [running, session, commit])

  const countdown = session.mode === 'countdown'
  const view = countdownView(session, now)
  const elapsed = elapsedSeconds(session, now)
  const target = session.targetSeconds ?? 0
  const forceHours = target >= 3600
  const reached = countdown && view.reached

  // Goal reached: one alert, never repeated after a reload, never an automatic finish (§8).
  useEffect(() => {
    if (!running || !countdown || !reached || session.targetNotified) return
    const at = targetReachedAt(session)
    if (at !== null && Date.now() - at < ALERT_WINDOW_MS && document.visibilityState === 'visible') {
      playGoalAlert()
      notifyGoal(t('timer.goalReached'), session.title || t('timer.goalReached'))
    }
    commit({ ...session, targetNotified: true })
  }, [running, countdown, reached, session, commit, t])

  const announcement = announcementFor(session, now)
  const announcementKey = announcement ? JSON.stringify(announcement) : ''
  const announcementText = useMemo(() => {
    if (!announcementKey) return ''
    const spoken = JSON.parse(announcementKey) as Announcement
    return spoken.kind === 'minutes' ? t('announce.minutes', { minutes: spoken.minutes }) : t(`announce.${spoken.kind}`)
  }, [announcementKey, t])

  const longRun = running && continuousRunMs(session, now) >= LONG_RUN_MS
  const reachedAt = reached ? targetReachedAt(session) : null

  const bigText = reached
    ? `+${formatClock(view.overtime)}`
    : countdown
      ? formatClock(view.remaining, forceHours)
      : formatClock(elapsed)
  const label = reached ? t('timer.goalReached') : countdown ? t('timer.remaining') : t('timer.elapsed')
  const sub = countdown
    ? t('timer.ofTarget', { elapsed: formatClock(elapsed, forceHours), target: formatClock(target, forceHours) })
    : session.status === 'paused'
      ? t('timer.paused')
      : null
  const progress = countdown ? (target > 0 ? Math.min(1, elapsed / target) : 0) : (elapsed % 60) / 60

  const setField = (patch: Partial<ActiveSession>) => commit({ ...session, ...patch })
  const savedAt = format.dateTime(new Date(session.lastPersistedAt), { timeStyle: 'short' })

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-6">
      <div className="flex items-center justify-between gap-3">
        <Link href="/" aria-label={t('minimize')} className={buttonVariants({ variant: 'outline', size: 'icon' })}>
          <X aria-hidden="true" />
        </Link>
        <div className="max-w-xs min-w-0 flex-1">
          <Label htmlFor={`${id}-instrument`} className="sr-only">
            {t('setup.instrument')}
          </Label>
          <InstrumentSelect
            id={`${id}-instrument`}
            instruments={instruments}
            value={session.instrumentId}
            onChange={(instrumentId) => setField({ instrumentId })}
          />
        </div>
        <p className="hidden text-xs text-text-muted sm:block">{t('timer.savedOnDevice', { time: savedAt })}</p>
      </div>

      {clockJumped ? (
        <p role="alert" className="rounded-card border border-border bg-accent p-3 text-sm">
          {t('timer.clockJump')}
        </p>
      ) : null}

      {longRun ? (
        <div role="alert" className="flex flex-col gap-3 rounded-card border border-border bg-accent p-4">
          <p className="font-semibold">{t('timer.longRunTitle')}</p>
          <p className="text-sm">{t('timer.longRunBody')}</p>
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => commit(splitRun(session, Date.now()))}>{t('timer.longRunYes')}</Button>
            <Button variant="outline" onClick={() => commit(finish(session, Date.now()))}>
              {t('timer.finish')}
            </Button>
          </div>
        </div>
      ) : null}

      <div className="grid gap-8 md:grid-cols-[1fr_17.5rem]">
        <section aria-label={t('timer.region')} className="flex flex-col items-center gap-6">
          <div className="relative grid size-[min(78vw,20.5rem)] place-items-center">
            <TimerRing progress={progress} reached={reached} />
            <div className="text-center">
              <p className="text-sm text-text-muted">{label}</p>
              <p
                role="timer"
                aria-live="off"
                className="my-1 font-mono text-[clamp(2.75rem,14vw,4.5rem)] leading-none font-semibold tabular-nums"
              >
                {bigText}
              </p>
              <p className="min-h-5 font-mono text-sm text-text-muted tabular-nums">{sub}</p>
            </div>
          </div>

          {reachedAt !== null && now - reachedAt >= ALERT_WINDOW_MS ? (
            <p className="text-sm text-text-muted">
              {t('timer.goalReachedAt', { time: format.dateTime(new Date(reachedAt), { timeStyle: 'short' }) })}
            </p>
          ) : null}

          <div className="flex items-center justify-center gap-4">
            <Button variant="outline" size="lg" onClick={() => commit(finish(session, Date.now()))}>
              <Square aria-hidden="true" fill="currentColor" className="size-4" />
              {t('timer.finish')}
            </Button>
            <Button
              size="icon"
              className="size-16 rounded-full shadow-fab"
              aria-label={running ? t('timer.pause') : t('timer.resume')}
              onClick={() => commit(running ? pause(session, Date.now()) : resume(session, Date.now()))}
            >
              {running ? (
                <Pause aria-hidden="true" fill="currentColor" className="size-6" />
              ) : (
                <Play aria-hidden="true" fill="currentColor" className="size-6" />
              )}
            </Button>
          </div>

          <div className="grid w-full max-w-lg gap-3 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor={`${id}-piece`}>{t('setup.piece')}</Label>
              <Input
                id={`${id}-piece`}
                maxLength={120}
                value={session.title}
                onChange={(e) => setField({ title: e.target.value })}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor={`${id}-goal`}>{t('setup.goal')}</Label>
              <Input
                id={`${id}-goal`}
                maxLength={500}
                value={session.goal}
                onChange={(e) => setField({ goal: e.target.value })}
              />
            </div>
          </div>
          <p className="text-xs text-text-muted sm:hidden">{t('timer.savedOnDevice', { time: savedAt })}</p>
        </section>

        <aside
          aria-label={t('timer.tools')}
          className="flex flex-col gap-4 rounded-card border border-border bg-surface p-4 shadow-card"
        >
          <Link
            href="/tools/metronome"
            className="flex min-h-11 items-center gap-3 rounded-[10px] px-1 font-semibold hover:bg-surface-2"
          >
            <Music2 aria-hidden="true" className="size-5" />
            {t('timer.openMetronome')}
          </Link>
          <Link
            href="/tools/tuner"
            className="flex min-h-11 items-center gap-3 rounded-[10px] px-1 font-semibold hover:bg-surface-2"
          >
            <Gauge aria-hidden="true" className="size-5" />
            {t('timer.openTuner')}
          </Link>
          <div className="flex flex-col gap-1.5 border-t border-border pt-4">
            <Label htmlFor={`${id}-notes`}>{t('timer.quickNotes')}</Label>
            <textarea
              id={`${id}-notes`}
              rows={4}
              maxLength={5000}
              value={session.notes}
              onChange={(e) => setField({ notes: e.target.value })}
              className="w-full resize-none rounded-[10px] border border-border bg-surface px-3 py-2 text-base outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/60 md:text-sm"
            />
          </div>
          {running && keepScreenAwake ? <p className="text-xs text-text-muted">{t('timer.wakeLockOn')}</p> : null}
        </aside>
      </div>

      <p role="status" aria-live="polite" className="sr-only">
        {announcementText}
      </p>
    </div>
  )
}
