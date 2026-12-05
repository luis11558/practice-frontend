import { createBrowserApiClient } from '@/lib/api/browser'
import { dashboardSchema, type Dashboard } from './schema'

/** One call for all of Home (`GET /v1/dashboard`, doc 03). A malformed payload throws, so the error state shows. */
export async function fetchDashboard(signal?: AbortSignal): Promise<Dashboard> {
  const payload = await createBrowserApiClient().get<unknown>('/v1/dashboard', signal ? { signal } : undefined)
  return dashboardSchema.parse(payload)
}
