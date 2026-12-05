'use client'

import { useLocale, useTranslations } from 'next-intl'
import { DataFreshness, OfflineUnavailable } from '@/features/offline/components/data-freshness'
import { greetingPeriod, hourInZone, longDayLabel } from '@/lib/home/rules'
import { useDashboard } from '../hooks'
import type { Dashboard } from '../schema'
import { HomeEmpty, HomeError, HomeSkeleton, StartPracticeButton } from './home-states'
import { RecentSessions } from './recent-sessions'
import { StreakCard } from './streak-card'
import { TodayProgress } from './today-progress'
import { WeekStrip } from './week-strip'

function Greeting({ data }: { data: Pick<Dashboard, 'displayName' | 'timezone'> | undefined }) {
  const t = useTranslations('home.greeting')
  const base = t(greetingPeriod(hourInZone(new Date(), data?.timezone ?? 'UTC')))
  const first = data?.displayName?.trim().split(/\s+/)[0]
  return first ? t('named', { greeting: base, name: first }) : base
}

/** Home (doc §7): everything comes from `GET /v1/dashboard`; nothing here is demo data. */
export function HomeScreen() {
  const t = useTranslations('home')
  const locale = useLocale()
  const query = useDashboard()
  const data = query.data

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          {data ? (
            <p className="text-sm text-text-muted first-letter:uppercase">{longDayLabel(data.today, locale)}</p>
          ) : null}
          <h1 className="mt-1 text-2xl font-semibold text-balance">
            {query.isSuccess ? <Greeting data={data} /> : t('heading')}
          </h1>
        </div>
        <StartPracticeButton className="w-full sm:w-auto" />
      </header>

      {data ? (
        <DataFreshness updatedAt={query.dataUpdatedAt} stale={query.fetchStatus === 'paused' || query.isError} />
      ) : null}
      {query.isPending && query.fetchStatus === 'paused' ? <OfflineUnavailable /> : null}
      {query.isPending && query.fetchStatus !== 'paused' ? <HomeSkeleton /> : null}
      {query.isError && !data ? (
        <HomeError error={query.error} onRetry={() => void query.refetch()} retrying={query.isFetching} />
      ) : null}
      {data && !data.hasSessions ? (
        <div className="flex flex-col gap-4 lg:grid lg:grid-cols-3">
          <div className="lg:col-span-2">
            <HomeEmpty />
          </div>
          <StreakCard data={data} />
        </div>
      ) : null}
      {data?.hasSessions ? (
        <div className="flex flex-col gap-4 lg:grid lg:grid-cols-3">
          <div className="lg:col-start-3 lg:row-start-1">
            <TodayProgress data={data} />
          </div>
          <div className="lg:col-start-3 lg:row-start-2">
            <StreakCard data={data} />
          </div>
          <div className="lg:col-span-2 lg:col-start-1 lg:row-span-2 lg:row-start-1">
            <WeekStrip days={data.days} today={data.today} />
          </div>
          <div className="lg:col-span-3 lg:row-start-3">
            <RecentSessions sessions={data.recent} today={data.today} />
          </div>
        </div>
      ) : null}
    </div>
  )
}
