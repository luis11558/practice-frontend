import type { ReactNode } from 'react'
import { getTranslations } from 'next-intl/server'
import { SyncChip } from '@/features/offline/components/sync-chip'
import { UpdateToast } from '@/features/offline/components/update-toast'
import { ActiveSessionBanner } from '@/features/practice/components/active-session-banner'
import { BottomNav } from './bottom-nav'
import { PracticeFab } from './practice-fab'
import { Sidebar } from './sidebar'

export async function AppShell({ children }: { children: ReactNode }) {
  const t = await getTranslations('common')

  return (
    <div className="flex min-h-dvh">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-lg focus:bg-primary focus:px-4 focus:py-3 focus:text-sm focus:font-semibold focus:text-primary-foreground"
      >
        {t('skipToContent')}
      </a>
      <Sidebar />
      <main
        id="main"
        tabIndex={-1}
        className="min-w-0 flex-1 px-4 pt-6 pb-[calc(6rem+env(safe-area-inset-bottom))] outline-none sm:px-8 sm:pt-8 sm:pb-28"
      >
        <div className="mx-auto w-full max-w-5xl">
          <div className="mb-4 flex justify-end">
            <SyncChip />
          </div>
          <ActiveSessionBanner />
          {children}
        </div>
      </main>
      <PracticeFab placement="floating" />
      <BottomNav />
      <UpdateToast />
    </div>
  )
}
