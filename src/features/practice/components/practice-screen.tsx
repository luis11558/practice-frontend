'use client'

import { useRouter } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { createBrowserApiClient } from '@/lib/api/browser'
import { ApiError } from '@/lib/api/errors'
import { newClientId } from '@/lib/practice/id'
import { startSession } from '@/lib/practice/session'
import type { PracticeData } from '../data'
import { useActiveSession } from '../hooks'
import { SetupPanel } from './setup-panel'
import { SummaryView, type SaveOutcome } from './summary-view'
import { TimerView } from './timer-view'

/** Practice flow: setup -> timer -> summary -> saved session -> Home. The active session lives in localStorage. */
export function PracticeScreen({
  instruments,
  defaultInstrumentId,
  defaultMode,
  defaultCountdownSeconds,
  keepScreenAwake,
}: PracticeData) {
  const t = useTranslations('practice')
  const router = useRouter()
  const { session, commit } = useActiveSession()

  if (session === undefined) {
    return (
      <p role="status" className="py-16 text-center text-text-muted">
        {t('loading')}
      </p>
    )
  }

  if (session === null) {
    return (
      <SetupPanel
        instruments={instruments}
        defaultInstrumentId={defaultInstrumentId}
        defaultMode={defaultMode}
        defaultCountdownSeconds={defaultCountdownSeconds}
        onStart={(choice) =>
          commit(
            startSession(
              {
                clientId: newClientId(),
                instrumentId: choice.instrumentId,
                mode: choice.mode,
                targetSeconds: choice.targetSeconds,
                title: choice.title.trim(),
                goal: choice.goal.trim(),
              },
              Date.now(),
            ),
          )
        }
      />
    )
  }

  if (session.status === 'finishing') {
    const instrumentName = instruments.find((item) => item.id === session.instrumentId)?.name ?? ''
    return (
      <SummaryView
        session={session}
        instrumentName={instrumentName}
        commit={commit}
        onSave={async (body): Promise<SaveOutcome> => {
          try {
            // Idempotent by client_id: retrying after a lost response returns the stored session (200).
            await createBrowserApiClient().post('/v1/sessions', body)
          } catch (error) {
            // 409 = this client_id was already recorded (and later deleted): nothing left to save.
            if (!(error instanceof ApiError && error.status === 409 && error.code === 'SESSION_DUPLICATE')) {
              return { ok: false, error }
            }
          }
          commit(null)
          router.replace(`/?saved=${body.duration_seconds}`)
          return { ok: true, durationSeconds: body.duration_seconds }
        }}
      />
    )
  }

  return <TimerView session={session} instruments={instruments} keepScreenAwake={keepScreenAwake} commit={commit} />
}
