'use client'

import { useId, useState } from 'react'
import { useTranslations } from 'next-intl'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { customRangeError, PERIODS, type Period } from '@/lib/stats/rules'
import { cn } from '@/lib/utils'

const OPTION =
  'inline-flex min-h-11 items-center justify-center rounded-[8px] px-3 text-sm whitespace-nowrap text-text-muted transition-colors hover:text-text aria-pressed:bg-surface aria-pressed:font-semibold aria-pressed:text-text aria-pressed:shadow-card motion-reduce:transition-none'

/** Segmented period control (doc §11: 7d, 30d, 90d, 6m, 1y, custom) plus "all". Custom applies on demand. */
export function PeriodSelector({
  period,
  today,
  customFrom,
  customTo,
  onPeriod,
  onCustom,
}: {
  period: Period
  today: string
  customFrom: string | null
  customTo: string | null
  onPeriod: (period: Exclude<Period, 'custom'>) => void
  onCustom: (from: string, to: string) => void
}) {
  const t = useTranslations('stats.period')
  const id = useId()
  const [open, setOpen] = useState(period === 'custom')
  const [from, setFrom] = useState(customFrom ?? '')
  const [to, setTo] = useState(customTo ?? '')
  const [attempted, setAttempted] = useState(false)
  const error = customRangeError(from, to, today)

  return (
    <div className="flex flex-col gap-3">
      <div role="group" aria-label={t('label')} className="flex flex-wrap gap-1 rounded-[10px] bg-surface-2 p-1">
        {PERIODS.map((value) => {
          const selected = value === 'custom' ? open : !open && period === value
          return (
            <button
              key={value}
              type="button"
              aria-pressed={selected}
              className={cn(OPTION, 'flex-1 sm:flex-none')}
              onClick={() => {
                if (value === 'custom') {
                  setOpen(true)
                } else {
                  setOpen(false)
                  onPeriod(value)
                }
              }}
            >
              {t(value)}
            </button>
          )
        })}
      </div>
      {open ? (
        <form
          className="flex flex-wrap items-end gap-3"
          onSubmit={(event) => {
            event.preventDefault()
            setAttempted(true)
            if (!error) onCustom(from, to)
          }}
        >
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={`${id}-from`}>{t('from')}</Label>
            <Input id={`${id}-from`} type="date" value={from} max={today} onChange={(e) => setFrom(e.target.value)} />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={`${id}-to`}>{t('to')}</Label>
            <Input id={`${id}-to`} type="date" value={to} max={today} onChange={(e) => setTo(e.target.value)} />
          </div>
          <Button type="submit">{t('apply')}</Button>
          {attempted && error ? (
            <p role="alert" className="basis-full text-sm text-danger">
              {t(`errors.${error}`)}
            </p>
          ) : null}
        </form>
      ) : null}
    </div>
  )
}
