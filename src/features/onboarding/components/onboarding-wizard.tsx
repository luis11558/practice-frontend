'use client'

import { AlertCircle } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/button'
import {
  buildCompleteOnboardingArgs,
  canContinue,
  mapRpcError,
  type OnboardingData,
  type OnboardingErrorKey,
  type StepIndex,
} from '@/lib/onboarding/rules'
import { createClient } from '@/lib/supabase/client'
import type { Catalog, Me } from '../types'
import { InstrumentStep } from './instrument-step'
import { PrivacyStep } from './privacy-step'
import { ProfileStep } from './profile-step'

const STEP_KEYS = ['profile', 'instrument', 'privacy'] as const

function initialData(me: Me): OnboardingData {
  const detected = typeof Intl !== 'undefined' ? Intl.DateTimeFormat().resolvedOptions().timeZone : ''
  return {
    nickname: me.profile.nickname ?? '',
    displayName: me.profile.display_name ?? '',
    countryCode: me.profile.country_code ?? '',
    timezone:
      me.profile.timezone && me.profile.timezone !== 'UTC' ? me.profile.timezone : detected || me.profile.timezone,
    primary: null,
    secondary: [],
    // Nothing preselected: the user must choose both (L6, L19).
    profileVisibility: null,
    statsVisibility: null,
  }
}

/** 3-step wizard. All state lives here, so Back/Continue never lose what was typed. */
export function OnboardingWizard({ me, catalog }: { me: Me; catalog: Catalog }) {
  const t = useTranslations('onboarding')
  const router = useRouter()
  const [step, setStep] = useState<StepIndex>(0)
  const [data, setData] = useState<OnboardingData>(() => initialData(me))
  const [nicknameTaken, setNicknameTaken] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<OnboardingErrorKey | null>(null)
  const headingRef = useRef<HTMLHeadingElement>(null)
  const firstRender = useRef(true)

  // Move focus to the step heading when the step changes (not on first paint).
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false
      return
    }
    headingRef.current?.focus()
  }, [step])

  const update = (patch: Partial<OnboardingData>) => setData((current) => ({ ...current, ...patch }))
  const isLast = step === 2
  const blocked = !canContinue(step, data) || (step === 0 && nicknameTaken)
  const args = useMemo(() => buildCompleteOnboardingArgs(data), [data])

  async function submit() {
    if (!args || submitting) return
    setSubmitting(true)
    setError(null)
    try {
      const { error: rpcError } = await createClient().rpc('complete_onboarding', args)
      if (rpcError) {
        const key = mapRpcError(rpcError)
        setError(key)
        if (key === 'nicknameTaken') {
          setNicknameTaken(true)
          setStep(0)
        }
        return
      }
      router.replace('/')
      router.refresh()
    } catch {
      setError('generic')
    } finally {
      setSubmitting(false)
    }
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault()
    if (blocked) return
    if (isLast) void submit()
    else setStep((step + 1) as StepIndex)
  }

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-1 flex-col gap-6">
      <nav aria-label={t('stepperLabel')}>
        <ol className="flex items-center gap-2 text-sm">
          {STEP_KEYS.map((key, index) => (
            <li
              key={key}
              aria-current={index === step ? 'step' : undefined}
              className={
                index === step
                  ? 'flex min-h-8 items-center gap-2 font-semibold text-foreground'
                  : 'flex min-h-8 items-center gap-2 text-text-muted'
              }
            >
              <span
                aria-hidden="true"
                className={
                  index <= step
                    ? 'grid size-6 place-items-center rounded-full bg-primary text-xs font-semibold text-primary-foreground'
                    : 'grid size-6 place-items-center rounded-full border border-border text-xs'
                }
              >
                {index + 1}
              </span>
              <span className={index === step ? '' : 'hidden sm:inline'}>{t(`steps.${key}`)}</span>
              {index < 2 ? <span aria-hidden="true" className="h-px w-6 bg-border sm:w-10" /> : null}
            </li>
          ))}
        </ol>
        <p className="mt-2 text-xs text-text-muted">{t('stepOf', { current: step + 1, total: 3 })}</p>
      </nav>

      <h1 ref={headingRef} tabIndex={-1} className="text-2xl font-semibold tracking-tight outline-none">
        {t(`${STEP_KEYS[step]}.title`)}
      </h1>

      {error ? (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-[10px] border border-danger/40 bg-danger/10 p-3 text-sm text-foreground"
        >
          <AlertCircle aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-danger" />
          <p>{t(`errors.${error}`)}</p>
        </div>
      ) : null}

      <div className="flex-1">
        {step === 0 ? (
          <ProfileStep
            data={data}
            update={(patch) => {
              if (patch.nickname !== undefined) setNicknameTaken(false)
              update(patch)
            }}
            taken={nicknameTaken}
            onTaken={setNicknameTaken}
          />
        ) : null}
        {step === 1 ? <InstrumentStep data={data} update={update} catalog={catalog} /> : null}
        {step === 2 ? <PrivacyStep data={data} update={update} /> : null}
      </div>

      <div className="flex flex-col gap-2">
        {isLast && blocked ? <p className="text-sm text-text-muted">{t('privacy.hint')}</p> : null}
        <div className="flex items-center justify-between gap-3">
          <Button
            type="button"
            variant="ghost"
            disabled={step === 0 || submitting}
            onClick={() => setStep((step - 1) as StepIndex)}
          >
            {t('back')}
          </Button>
          <Button type="submit" size="lg" disabled={blocked || submitting} aria-disabled={blocked || submitting}>
            {isLast ? (submitting ? t('finishing') : t('finish')) : t('continue')}
          </Button>
        </div>
      </div>
    </form>
  )
}
