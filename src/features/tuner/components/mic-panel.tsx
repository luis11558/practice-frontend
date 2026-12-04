'use client'

import { Mic, MicOff, TriangleAlert } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { Button } from '@/components/ui/button'
import type { TunerPhase } from '../hooks'

/**
 * Everything the tuner shows instead of the readings while the microphone is not listening: the explanation
 * before asking, and one clear message with a way out for each failure.
 */
export function MicPanel({ phase, onStart }: { phase: Exclude<TunerPhase, 'listening'>; onStart: () => void }) {
  const t = useTranslations('tuner.mic')
  const blocked = phase === 'insecure' || phase === 'unsupported'
  const ask = phase === 'prompt' || phase === 'checking'
  const waiting = phase === 'requesting'
  const Icon = ask || waiting ? Mic : phase === 'denied' || phase === 'no-device' ? MicOff : TriangleAlert

  return (
    <section
      aria-label={t('section')}
      className="flex flex-col items-center gap-4 rounded-card border border-border bg-surface p-6 text-center shadow-card sm:p-10"
    >
      <span aria-hidden="true" className="grid size-14 place-items-center rounded-full bg-capri-50 text-capri-dark">
        <Icon className="size-7" />
      </span>
      <h2 className="text-xl font-semibold text-balance">{t(`${phase === 'checking' ? 'prompt' : phase}.title`)}</h2>
      <p className="max-w-md text-sm text-pretty text-text-muted">
        {t(`${phase === 'checking' ? 'prompt' : phase}.body`)}
      </p>
      {phase === 'denied' || phase === 'busy' || phase === 'error' || phase === 'ended' || phase === 'no-device' ? (
        <ol className="max-w-md list-decimal space-y-1 pl-5 text-left text-sm text-text-muted">
          {(['1', '2', '3'] as const).map((step) => (
            <li key={step}>{t(`${phase}.steps.${step}`)}</li>
          ))}
        </ol>
      ) : null}
      {!blocked ? (
        <Button type="button" size="lg" onClick={onStart} disabled={waiting || phase === 'checking'}>
          <Mic aria-hidden="true" />
          {waiting ? t('requesting.action') : ask ? t('prompt.action') : t('retry')}
        </Button>
      ) : null}
      <p role="status" className="sr-only">
        {waiting ? t('requesting.title') : ''}
      </p>
    </section>
  )
}
