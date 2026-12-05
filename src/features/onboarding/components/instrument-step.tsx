'use client'

import { InstrumentPicker } from '@/features/instruments/components/instrument-picker'
import type { OnboardingData } from '@/lib/onboarding/rules'
import type { Catalog } from '../types'

export function InstrumentStep({
  data,
  update,
  catalog,
}: {
  data: OnboardingData
  update: (patch: Partial<OnboardingData>) => void
  catalog: Catalog
}) {
  return (
    <InstrumentPicker
      selection={{ primary: data.primary, secondary: data.secondary }}
      onChange={update}
      items={catalog.items}
    />
  )
}
