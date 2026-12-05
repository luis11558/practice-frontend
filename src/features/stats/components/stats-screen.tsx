'use client'

import { useState } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import { DataFreshness, OfflineUnavailable } from '@/features/offline/components/data-freshness'
import { longDayLabel } from '@/lib/home/rules'
import { DEFAULT_PERIOD, type StatsFilters } from '@/lib/stats/rules'
import { useStats } from '../hooks'
import { ActivityMap } from './activity-map'
import { ComparisonCard } from './comparison-card'
import { FocusCard } from './focus-card'
import { InstrumentCard } from './instrument-card'
import { InstrumentFilter } from './instrument-filter'
import { KpiCards } from './kpi-cards'
import { MoodCard } from './mood-card'
import { PeriodSelector } from './period-selector'
import { StatsEmpty, StatsError, StatsSkeleton } from './stats-states'
import { TimeChart } from './time-chart'

/** Stats (doc §11): everything comes from `GET /v1/stats`; nothing here is demo data. */
export function StatsScreen() {
  const t = useTranslations('stats')
  const locale = useLocale()
  const [filters, setFilters] = useState<StatsFilters>({
    period: DEFAULT_PERIOD,
    from: null,
    to: null,
    instrumentId: null,
  })
  const query = useStats(filters)
  const data = query.data
  const stale = query.isPlaceholderData
  const paused = query.fetchStatus === 'paused'
  // Offline and nothing saved for this period/filter (only a placeholder from the previous numbers, or nothing).
  const unavailable = paused && (query.isPending || query.isPlaceholderData)
  const options = data?.instruments ?? []
  const isDefault = filters.period === DEFAULT_PERIOD && filters.instrumentId === null
  const reset = () => setFilters({ period: DEFAULT_PERIOD, from: null, to: null, instrumentId: null })
  const showFilter = options.length > 1 || filters.instrumentId !== null

  return (
    <div className="flex flex-col gap-5">
      <header>
        {data ? (
          <p className="text-sm text-text-muted">
            {t('asOf', { date: longDayLabel(data.today, locale), timezone: data.timezone })}
          </p>
        ) : null}
        <h1 className="mt-1 text-2xl font-semibold text-balance">{t('title')}</h1>
      </header>

      {query.isError && !data ? (
        <StatsError
          error={query.error}
          onRetry={() => void query.refetch()}
          retrying={query.isFetching}
          {...(isDefault ? {} : { onReset: reset })}
        />
      ) : null}
      {unavailable ? <OfflineUnavailable body={t('offlineNoData')} /> : null}
      {!unavailable && data ? <DataFreshness updatedAt={query.dataUpdatedAt} stale={paused || query.isError} /> : null}
      {query.isPending && !paused ? <StatsSkeleton /> : null}
      {data && !data.hasSessions ? <StatsEmpty /> : null}
      {data?.hasSessions ? (
        <div
          aria-busy={stale}
          className={
            stale
              ? 'flex flex-col gap-5 opacity-60 transition-opacity motion-reduce:transition-none'
              : 'flex flex-col gap-5'
          }
        >
          <div className="flex flex-col gap-3">
            <PeriodSelector
              period={filters.period}
              today={data.today}
              customFrom={filters.from}
              customTo={filters.to}
              onPeriod={(period) => setFilters((f) => ({ ...f, period, from: null, to: null }))}
              onCustom={(from, to) => setFilters((f) => ({ ...f, period: 'custom', from, to }))}
            />
            {showFilter ? (
              <InstrumentFilter
                instruments={options}
                selected={filters.instrumentId}
                onSelect={(instrumentId) => setFilters((f) => ({ ...f, instrumentId }))}
              />
            ) : null}
            <p className="text-sm text-text-muted">
              {t('range', {
                start: longDayLabel(data.start, locale),
                end: longDayLabel(data.end, locale),
              })}
            </p>
          </div>
          {query.isError ? (
            <StatsError error={query.error} onRetry={() => void query.refetch()} retrying={query.isFetching} />
          ) : null}
          <KpiCards stats={data} />
          <ActivityMap stats={data} />
          <div className="grid gap-4 lg:grid-cols-2">
            <TimeChart key={`${data.start}|${data.end}|${data.granularity}|${data.instrumentId ?? ''}`} stats={data} />
            <div className="flex flex-col gap-4">
              <ComparisonCard stats={data} />
              {data.instrumentId === null ? <InstrumentCard stats={data} /> : null}
            </div>
            <FocusCard stats={data} />
            <MoodCard stats={data} />
          </div>
        </div>
      ) : null}
    </div>
  )
}
