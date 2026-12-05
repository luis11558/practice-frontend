'use client'

import { NextIntlClientProvider, useTranslations } from 'next-intl'
import dynamic from 'next/dynamic'
import Link from 'next/link'
import { useEffect, useState, useSyncExternalStore } from 'react'
import { z } from 'zod'
import { Logo } from '@/components/brand/logo'
import type { Locale } from '@/i18n/resolve-locale'
import { parseMetronomeSettings, DEFAULT_SETTINGS } from '@/lib/metronome/rules'
import { getDb } from '@/lib/offline/db'
import { readScopeUser } from '@/lib/offline/scope'
import { pickShellLocale } from '@/lib/offline/shell-locale'
import { reconnectHref, shellViewFor } from '@/lib/offline/shell-routes'
import {
  metronomeSnapshotSchema,
  practiceSnapshotSchema,
  profileSnapshotSchema,
  tunerSnapshotSchema,
} from '@/lib/offline/snapshot-schemas'
import { loadSnapshot, type SnapshotName } from '@/lib/offline/snapshots'
import { clampA4 } from '@/lib/tuner/notes'
import { useOffline, OfflineProvider } from '../context'
import { useOnlineStatus } from '../hooks'
import { OfflineUnavailable } from './data-freshness'
import { SyncChip } from './sync-chip'

// Each tool is its own chunk: all of them are precached by the worker, none is loaded until its URL is asked for.
const HomeScreen = dynamic(() => import('@/features/home/components/home-screen').then((m) => m.HomeScreen), {
  ssr: false,
})
const StatsScreen = dynamic(() => import('@/features/stats/components/stats-screen').then((m) => m.StatsScreen), {
  ssr: false,
})
const PracticeScreen = dynamic(
  () => import('@/features/practice/components/practice-screen').then((m) => m.PracticeScreen),
  { ssr: false },
)
const MetronomeScreen = dynamic(
  () => import('@/features/metronome/components/metronome-screen').then((m) => m.MetronomeScreen),
  { ssr: false },
)
const TunerScreen = dynamic(() => import('@/features/tuner/components/tuner-screen').then((m) => m.TunerScreen), {
  ssr: false,
})
const SessionSavedNotice = dynamic(
  () => import('@/features/practice/components/session-saved-notice').then((m) => m.SessionSavedNotice),
  { ssr: false },
)

const subscribeNothing = () => () => {}
const readLocation = () => `${window.location.pathname}${window.location.search}`

function useLocation(): { pathname: string; search: string } | null {
  const raw = useSyncExternalStore(subscribeNothing, readLocation, () => null)
  if (raw === null) return null
  const at = raw.indexOf('?')
  return at === -1 ? { pathname: raw, search: '' } : { pathname: raw.slice(0, at), search: raw.slice(at) }
}

function useSnapshotData<S extends z.ZodType>(name: SnapshotName, schema: S) {
  const offline = useOffline()
  const [state, setState] = useState<
    { status: 'loading' } | { status: 'missing' } | { status: 'ready'; data: z.infer<S>; savedAt: number }
  >({
    status: 'loading',
  })
  const userId = offline?.userId
  const ready = offline?.ready
  useEffect(() => {
    if (!ready || !userId) return
    let cancelled = false
    void (async () => {
      const db = await getDb()
      const found = db ? await loadSnapshot(db, userId, name, schema) : null
      if (!cancelled)
        setState(found ? { status: 'ready', data: found.data, savedAt: found.savedAt } : { status: 'missing' })
    })()
    return () => {
      cancelled = true
    }
  }, [ready, userId, name, schema])
  return state
}

function Loading() {
  const t = useTranslations('offline.shell')
  return (
    <p role="status" className="py-16 text-center text-text-muted">
      {t('loading')}
    </p>
  )
}

function PracticeView() {
  const snapshot = useSnapshotData('practice', practiceSnapshotSchema)
  const t = useTranslations('offline.shell')
  if (snapshot.status === 'loading') return <Loading />
  if (snapshot.status === 'missing')
    return <OfflineUnavailable title={t('practiceNeedsData')} body={t('practiceNeedsDataBody')} />
  return <PracticeScreen {...snapshot.data} />
}

function MetronomeView({ userId }: { userId: string }) {
  const snapshot = useSnapshotData('metronome', metronomeSnapshotSchema)
  if (snapshot.status === 'loading') return <Loading />
  const data = snapshot.status === 'ready' ? snapshot.data : null
  return (
    <MetronomeScreen
      userId={userId}
      settings={data ? parseMetronomeSettings(data.settings) : DEFAULT_SETTINGS}
      keepScreenAwake={data?.keepScreenAwake ?? false}
      loadFailed={data === null}
    />
  )
}

function TunerView({ userId }: { userId: string }) {
  const snapshot = useSnapshotData('tuner', tunerSnapshotSchema)
  if (snapshot.status === 'loading') return <Loading />
  const data = snapshot.status === 'ready' ? snapshot.data : null
  return (
    <TunerScreen
      userId={userId}
      a4Hz={data ? clampA4(data.a4Hz) : 440}
      naming={data?.naming ?? 'english'}
      keepScreenAwake={data?.keepScreenAwake ?? false}
      instruments={data?.instruments ?? []}
      loadFailed={data === null}
    />
  )
}

function ProfileView() {
  const snapshot = useSnapshotData('profile', profileSnapshotSchema)
  const t = useTranslations('offline.shell')
  if (snapshot.status === 'loading') return <Loading />
  const name = snapshot.status === 'ready' ? (snapshot.data.displayName ?? snapshot.data.nickname) : null
  return <OfflineUnavailable title={name ?? undefined} body={t('profileBody')} />
}

function ShellBody({ pathname, search, userId }: { pathname: string; search: string; userId: string }) {
  const view = shellViewFor(pathname)
  const params = new URLSearchParams(search)
  const saved = Number(params.get('saved'))
  switch (view) {
    case 'home':
      return (
        <>
          {Number.isInteger(saved) && saved >= 1 && saved <= 86_400 ? (
            <SessionSavedNotice seconds={saved} pending={params.get('pending') === '1'} basePath="/" />
          ) : null}
          <HomeScreen />
        </>
      )
    case 'stats':
      return <StatsScreen />
    case 'practice':
      return <PracticeView />
    case 'metronome':
      return <MetronomeView userId={userId} />
    case 'tuner':
      return <TunerView userId={userId} />
    default:
      return pathname.startsWith('/profile') ? <ProfileView /> : <OfflineUnavailable />
  }
}

const LINKS = [
  { href: '/', key: 'home' },
  { href: '/stats', key: 'stats' },
  { href: '/practice', key: 'practice' },
  { href: '/tools/metronome', key: 'metronome' },
  { href: '/tools/tuner', key: 'tuner' },
] as const

function ShellFrame({ pathname, search, userId }: { pathname: string; search: string; userId: string | null }) {
  const t = useTranslations('offline.shell')
  const nav = useTranslations('nav')
  const online = useOnlineStatus()

  return (
    <div className="min-h-dvh">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-surface px-4 py-3 sm:px-8">
        <Link href="/" prefetch={false} aria-label={nav('home')} className="rounded-lg px-1.5 py-1">
          <Logo />
        </Link>
        <SyncChip />
      </header>
      <nav aria-label={nav('label')} className="border-b border-border bg-surface px-4 sm:px-8">
        <ul className="flex gap-1 overflow-x-auto py-1">
          {LINKS.map(({ href, key }) => (
            <li key={href}>
              {/* Plain anchors on purpose: without a network a full navigation is answered by this same shell. */}
              <a
                href={href}
                aria-current={pathname === href ? 'page' : undefined}
                className="flex min-h-11 items-center rounded-lg px-3 text-sm font-medium text-text-muted hover:bg-surface-2 hover:text-foreground aria-[current=page]:bg-surface-2 aria-[current=page]:text-foreground"
              >
                {t(`links.${key}`)}
              </a>
            </li>
          ))}
        </ul>
      </nav>
      <main id="main" className="mx-auto w-full max-w-5xl px-4 py-6 sm:px-8 sm:py-8">
        <div
          role="status"
          className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-card border border-border bg-accent p-3 text-sm"
        >
          <p>{online ? t('serverUnreachable') : t('offlineBanner')}</p>
          <a
            href={reconnectHref(pathname, search)}
            className="inline-flex min-h-11 items-center rounded-lg px-3 font-semibold text-capri-dark underline underline-offset-4"
          >
            {t('retry')}
          </a>
        </div>
        {userId ? (
          <ShellBody pathname={pathname} search={search} userId={userId} />
        ) : (
          <OfflineUnavailable title={t('signInTitle')} body={t('signInBody')} />
        )}
      </main>
    </div>
  )
}

/**
 * The page the service worker answers with when a navigation cannot reach the server. It is static and identical
 * for everybody (precached): it holds no private data. The client code decides what to show from the URL that was
 * asked for and from THIS device's data of the last signed-in user (IndexedDB), the same data the online app persists.
 */
export function OfflineShell() {
  const location = useLocation()
  // Read from the browser (cookie, languages, localStorage marker) as external state; `null` on the server.
  const locale = useSyncExternalStore<Locale | null>(
    subscribeNothing,
    () => pickShellLocale(document.cookie, navigator.languages ?? [navigator.language]),
    () => null,
  )
  const savedUser = useSyncExternalStore<string | null>(
    subscribeNothing,
    () => readScopeUser() ?? '',
    () => null,
  )
  const userId = savedUser === '' ? null : savedUser
  const [messages, setMessages] = useState<Record<string, unknown> | null>(null)

  useEffect(() => {
    if (!locale) return
    let cancelled = false
    void import(`@/messages/${locale}.json`).then((module) => {
      if (!cancelled) setMessages(module.default as Record<string, unknown>)
    })
    return () => {
      cancelled = true
    }
  }, [locale])

  if (!location || !locale || !messages || savedUser === null) return null
  const frame = <ShellFrame pathname={location.pathname} search={location.search} userId={userId} />
  return (
    <NextIntlClientProvider locale={locale} messages={messages}>
      {userId ? <OfflineProvider userId={userId}>{frame}</OfflineProvider> : frame}
    </NextIntlClientProvider>
  )
}
