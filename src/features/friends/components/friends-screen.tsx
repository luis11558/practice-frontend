'use client'

import { X } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { friendErrorKey } from '@/lib/friends/rules'
import { cn } from '@/lib/utils'
import { useFriendActions, useFriends, useRequests } from '../hooks'
import { FriendCard } from './friend-card'
import { FriendSearch } from './friend-search'
import { FriendsEmpty, FriendsError, FriendsSkeleton } from './friends-states'
import { IncomingRequests, OutgoingRequests } from './request-lists'

type Tab = 'friends' | 'requests'

/**
 * Friends (doc §12, mockup 06): search by nickname, friends with their streak and recent time, and the pending
 * requests. Everything is read from the friends API (privacy is decided in SQL); nothing here is demo data.
 * Below 1024px the two lists are tabs; on desktop they sit side by side.
 */
export function FriendsScreen() {
  const t = useTranslations('friends')
  const tErrors = useTranslations('friends.errors')
  const [tab, setTab] = useState<Tab>('friends')
  const [failure, setFailure] = useState<ReturnType<typeof friendErrorKey> | null>(null)
  const friends = useFriends()
  const incoming = useRequests('incoming')
  const outgoing = useRequests('outgoing')
  const actions = useFriendActions((error) => setFailure(friendErrorKey(error)))

  const run =
    <T,>(mutate: (value: T) => void) =>
    (value: T) => {
      setFailure(null)
      mutate(value)
    }
  const send = run((nickname: string) => actions.send.mutate(nickname))
  const accept = run((target: { id: string; nickname: string }) => actions.accept.mutate(target))
  const decline = run((target: { id: string; nickname: string }) => actions.decline.mutate(target))
  const cancel = run((target: { id: string; nickname: string }) => actions.cancel.mutate(target))
  const remove = run((nickname: string) => actions.remove.mutate(nickname))

  const friendCount = friends.data?.length ?? 0
  const incomingCount = incoming.data?.length ?? 0
  const outgoingCount = outgoing.data?.length ?? 0
  const loaded = friends.data !== undefined && incoming.data !== undefined

  return (
    <div className="flex flex-col gap-5">
      <header>
        {loaded ? (
          <p className="text-sm text-text-muted">{t('summary', { friends: friendCount, requests: incomingCount })}</p>
        ) : null}
        <h1 className="mt-1 text-2xl font-semibold text-balance">{t('title')}</h1>
      </header>

      <FriendSearch onSend={send} onAccept={accept} />

      {failure ? (
        <div
          role="alert"
          className="flex max-w-xl items-start gap-3 rounded-card border border-border bg-surface p-3.5 text-sm shadow-card"
        >
          <p className="flex-1">{tErrors(failure)}</p>
          <Button variant="ghost" size="icon" aria-label={t('dismiss')} onClick={() => setFailure(null)}>
            <X aria-hidden="true" />
          </Button>
        </div>
      ) : null}

      <div
        role="group"
        aria-label={t('tabs.label')}
        className="inline-flex w-full gap-1 rounded-[10px] bg-surface-2 p-1 lg:hidden"
      >
        {(['friends', 'requests'] as const).map((value) => (
          <button
            key={value}
            type="button"
            aria-pressed={tab === value}
            onClick={() => setTab(value)}
            className={cn(
              'flex min-h-11 flex-1 items-center justify-center gap-2 rounded-lg px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring',
              tab === value ? 'bg-surface font-semibold shadow-card' : 'text-text-muted',
            )}
          >
            {value === 'friends' ? t('tabs.friends', { count: friendCount }) : t('tabs.requests')}
            {value === 'requests' && incomingCount > 0 ? (
              <span className="rounded-full bg-primary px-2 text-xs font-semibold text-primary-foreground">
                {incomingCount}
              </span>
            ) : null}
          </button>
        ))}
      </div>

      <div className="grid gap-5 lg:grid-cols-[1fr_20rem]">
        <section aria-labelledby="friends-heading" className={cn(tab !== 'friends' && 'hidden lg:block')}>
          <h2 id="friends-heading" className="mb-2.5 text-sm font-semibold text-text-muted">
            {t('list.title')}
          </h2>
          {friends.isPending ? <FriendsSkeleton /> : null}
          {friends.isError && !friends.data ? (
            <FriendsError
              what="friends"
              error={friends.error}
              onRetry={() => void friends.refetch()}
              retrying={friends.isFetching}
            />
          ) : null}
          {friends.data && friends.data.length === 0 ? <FriendsEmpty /> : null}
          {friends.data && friends.data.length > 0 ? (
            <ul className="flex flex-col gap-2">
              {friends.data.map((friend) => (
                <FriendCard key={friend.nickname} friend={friend} onRemove={() => remove(friend.nickname)} />
              ))}
            </ul>
          ) : null}
        </section>

        <section
          aria-label={t('requests.title')}
          className={cn('flex flex-col gap-5', tab !== 'requests' && 'hidden lg:flex')}
        >
          <div>
            <h2 className="mb-2.5 text-sm font-semibold text-text-muted">
              {t('requests.incomingTitle', { count: incomingCount })}
            </h2>
            <div className="rounded-card border border-border bg-surface px-3.5 shadow-card">
              {incoming.isPending ? <div className="py-3 text-sm text-text-muted">{t('loading')}</div> : null}
              {incoming.isError && !incoming.data ? (
                <FriendsError
                  what="requests"
                  error={incoming.error}
                  onRetry={() => void incoming.refetch()}
                  retrying={incoming.isFetching}
                />
              ) : null}
              {incoming.data ? (
                <IncomingRequests requests={incoming.data} onAccept={accept} onDecline={decline} />
              ) : null}
            </div>
          </div>
          <div>
            <h2 className="mb-2.5 text-sm font-semibold text-text-muted">
              {t('requests.outgoingTitle', { count: outgoingCount })}
            </h2>
            <div className="rounded-card border border-border bg-surface px-3.5 shadow-card">
              {outgoing.isPending ? <div className="py-3 text-sm text-text-muted">{t('loading')}</div> : null}
              {outgoing.isError && !outgoing.data ? (
                <FriendsError
                  what="requests"
                  error={outgoing.error}
                  onRetry={() => void outgoing.refetch()}
                  retrying={outgoing.isFetching}
                />
              ) : null}
              {outgoing.data ? <OutgoingRequests requests={outgoing.data} onCancel={cancel} /> : null}
            </div>
          </div>
        </section>
      </div>
    </div>
  )
}
