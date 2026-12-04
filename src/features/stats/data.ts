import { createBrowserApiClient } from '@/lib/api/browser'
import { statsQueryParams, type StatsFilters } from '@/lib/stats/rules'
import { statsSchema, type Stats } from './schema'

/** One call for the whole Stats screen (`GET /v1/stats`, doc 03). A malformed payload throws → error state. */
export async function fetchStats(filters: StatsFilters, signal?: AbortSignal): Promise<Stats> {
  const payload = await createBrowserApiClient().get<unknown>('/v1/stats', {
    query: statsQueryParams(filters),
    ...(signal ? { signal } : {}),
  })
  return statsSchema.parse(payload)
}
