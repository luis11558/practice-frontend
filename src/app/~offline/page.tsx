import type { Metadata } from 'next'
import { OfflineShell } from '@/features/offline/components/offline-shell'

export const metadata: Metadata = { title: 'PRACTICE', robots: { index: false } }

/** Static shell served by the service worker when a navigation fails (see `src/app/sw.ts`). Public path. */
export default function OfflinePage() {
  return <OfflineShell />
}
