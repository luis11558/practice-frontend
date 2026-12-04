'use client'

import { keepPreviousData, useQuery } from '@tanstack/react-query'
import type { StatsFilters } from '@/lib/stats/rules'
import { queryKeys } from '@/lib/query/keys'
import { fetchStats } from './data'

/** Re-read on mount (a practice just saved must be counted); the previous numbers stay while a filter changes. */
export function useStats(filters: StatsFilters) {
  return useQuery({
    queryKey: queryKeys.stats(filters),
    queryFn: ({ signal }) => fetchStats(filters, signal),
    staleTime: 0,
    refetchOnMount: 'always',
    placeholderData: keepPreviousData,
  })
}
