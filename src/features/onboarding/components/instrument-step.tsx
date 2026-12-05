'use client'

import { Check, Plus, Search } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { useId, useMemo, useState } from 'react'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { selectPrimary, toggleSecondary, type OnboardingData } from '@/lib/onboarding/rules'
import { FAMILIES, type Catalog, type Family } from '../types'

function fold(value: string): string {
  return value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
}

export function InstrumentStep({
  data,
  update,
  catalog,
}: {
  data: OnboardingData
  update: (patch: Partial<OnboardingData>) => void
  catalog: Catalog
}) {
  const t = useTranslations('onboarding.instrument')
  const id = useId()
  const [family, setFamily] = useState<Family | 'all'>('all')
  const [query, setQuery] = useState('')

  const byId = useMemo(() => new Map(catalog.items.map((item) => [item.id, item])), [catalog.items])
  const visible = useMemo(() => {
    const needle = fold(query.trim())
    return catalog.items
      .filter((item) => family === 'all' || item.family === family)
      .filter((item) => !needle || fold(item.name).includes(needle))
      .sort((a, b) => a.sort_order - b.sort_order)
  }, [catalog.items, family, query])

  const primaryName = data.primary ? byId.get(data.primary)?.name : undefined
  const others = data.secondary.map((secondaryId) => byId.get(secondaryId)?.name).filter(Boolean)

  const tabClass = (active: boolean) =>
    active
      ? 'inline-flex min-h-11 items-center rounded-full bg-primary px-4 text-sm font-semibold text-primary-foreground'
      : 'inline-flex min-h-11 items-center rounded-full border border-border px-4 text-sm text-foreground hover:bg-surface-2'

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${id}-search`}>{t('searchLabel')}</Label>
        <div className="relative flex items-center">
          <Search aria-hidden="true" className="pointer-events-none absolute left-3 size-5 text-text-muted" />
          <Input
            id={`${id}-search`}
            type="search"
            className="pl-10"
            placeholder={t('searchPlaceholder')}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </div>
      </div>

      <div role="group" aria-label={t('families.label')} className="flex flex-wrap gap-2">
        {(['all', ...FAMILIES] as const).map((key) => (
          <button
            key={key}
            type="button"
            aria-pressed={family === key}
            className={tabClass(family === key)}
            onClick={() => setFamily(key)}
          >
            {t(`families.${key}`)}
          </button>
        ))}
      </div>

      {visible.length === 0 ? (
        <p className="text-text-muted">{t('noResults')}</p>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {visible.map((item) => {
            const isPrimary = data.primary === item.id
            const isSecondary = data.secondary.includes(item.id)
            return (
              <li
                key={item.id}
                className={
                  isPrimary
                    ? 'flex flex-col gap-3 rounded-[12px] border-2 border-primary bg-surface-2 p-4'
                    : 'flex flex-col gap-3 rounded-[12px] border border-border p-4'
                }
              >
                <span className="font-semibold">{item.name}</span>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    aria-pressed={isPrimary}
                    className={tabClass(isPrimary)}
                    onClick={() => update(selectPrimary({ primary: data.primary, secondary: data.secondary }, item.id))}
                  >
                    {isPrimary ? <Check aria-hidden="true" className="mr-1 size-4" /> : null}
                    {t('primary')}
                  </button>
                  {!isPrimary ? (
                    <button
                      type="button"
                      aria-pressed={isSecondary}
                      className={tabClass(isSecondary)}
                      onClick={() =>
                        update(toggleSecondary({ primary: data.primary, secondary: data.secondary }, item.id))
                      }
                    >
                      {isSecondary ? (
                        <Check aria-hidden="true" className="mr-1 size-4" />
                      ) : (
                        <Plus aria-hidden="true" className="mr-1 size-4" />
                      )}
                      {t('alsoPlay')}
                    </button>
                  ) : null}
                </div>
              </li>
            )
          })}
        </ul>
      )}

      <p aria-live="polite" className="text-sm text-text-muted">
        {primaryName
          ? `${t('summaryPrimary', { name: primaryName })}${others.length ? ` · ${t('summaryOthers', { names: others.join(', ') })}` : ''}`
          : t('missingPrimary')}
      </p>
    </div>
  )
}
