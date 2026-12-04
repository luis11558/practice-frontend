'use client'

import { useQuery } from '@tanstack/react-query'
import { queryKeys } from '@/lib/query/keys'
import { fetchDashboard } from './data'

/** Always re-read on mount: right after saving a practice the numbers must include it (no stale cache). */
export function useDashboard() {
  return useQuery({
    queryKey: queryKeys.dashboard,
    queryFn: ({ signal }) => fetchDashboard(signal),
    staleTime: 0,
    refetchOnMount: 'always',
  })
}
