'use client'

import { useTranslations } from 'next-intl'
import type { OnboardingData, Visibility } from '@/lib/onboarding/rules'

const OPTIONS: Visibility[] = ['public', 'friends', 'private']

/** Visibility radios shared with the profile privacy section; option labels come from `onboarding.privacy`. */
export function RadioGroup({
  legend,
  name,
  value,
  labelKey,
  onChange,
}: {
  legend: string
  name: string
  value: Visibility | null
  labelKey: 'profile' | 'stats'
  onChange: (value: Visibility) => void
}) {
  const t = useTranslations('onboarding.privacy')
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-1 font-semibold">{legend}</legend>
      {OPTIONS.map((option) => (
        <label
          key={option}
          className={
            value === option
              ? 'flex min-h-11 cursor-pointer items-center gap-3 rounded-[10px] border-2 border-primary bg-surface-2 px-3'
              : 'flex min-h-11 cursor-pointer items-center gap-3 rounded-[10px] border border-border px-3 hover:bg-surface-2'
          }
        >
          <input
            type="radio"
            name={name}
            value={option}
            checked={value === option}
            onChange={() => onChange(option)}
            className="size-4 accent-[var(--capri-dark,#0a7faa)]"
          />
          {t(`${labelKey}.${option}`)}
        </label>
      ))}
    </fieldset>
  )
}

export function PrivacyStep({
  data,
  update,
}: {
  data: OnboardingData
  update: (patch: Partial<OnboardingData>) => void
}) {
  const t = useTranslations('onboarding.privacy')
  return (
    <div className="flex max-w-sm flex-col gap-6">
      <p className="text-text-muted">{t('description')}</p>
      <RadioGroup
        legend={t('profileLegend')}
        name="profileVisibility"
        value={data.profileVisibility}
        labelKey="profile"
        onChange={(profileVisibility) => update({ profileVisibility })}
      />
      <RadioGroup
        legend={t('statsLegend')}
        name="statsVisibility"
        value={data.statsVisibility}
        labelKey="stats"
        onChange={(statsVisibility) => update({ statsVisibility })}
      />
      <p className="text-sm text-text-muted">{t('note')}</p>
    </div>
  )
}
