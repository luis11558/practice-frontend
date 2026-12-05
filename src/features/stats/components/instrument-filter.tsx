'use client'

import { useTranslations } from 'next-intl'
import { cn } from '@/lib/utils'

const CHIP =
  'inline-flex min-h-11 items-center rounded-full border border-border bg-surface px-4 text-sm transition-colors hover:bg-surface-2 aria-pressed:border-capri aria-pressed:bg-capri-50 aria-pressed:font-semibold motion-reduce:transition-none'

/** "All" plus the user's instruments. The server applies the filter to every number on the screen. */
export function InstrumentFilter({
  instruments,
  selected,
  onSelect,
}: {
  instruments: readonly { id: string; name: string }[]
  selected: string | null
  onSelect: (id: string | null) => void
}) {
  const t = useTranslations('stats.instrument')
  return (
    <div role="group" aria-label={t('label')} className="flex flex-wrap gap-2">
      <button type="button" aria-pressed={selected === null} className={cn(CHIP)} onClick={() => onSelect(null)}>
        {t('all')}
      </button>
      {instruments.map((instrument) => (
        <button
          key={instrument.id}
          type="button"
          aria-pressed={selected === instrument.id}
          className={cn(CHIP)}
          onClick={() => onSelect(instrument.id)}
        >
          {instrument.name}
        </button>
      ))}
    </div>
  )
}
