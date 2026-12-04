'use client'

import { X } from 'lucide-react'
import { useFormatter, useTranslations } from 'next-intl'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import type { FriendRequest } from '../schema'
import { PersonAvatar } from './person-avatar'

function RequestRow({ request, children }: { request: FriendRequest; children: React.ReactNode }) {
  const format = useFormatter()
  const [now] = useState(() => Date.now())
  const t = useTranslations('friends.requests')
  const sub = request.displayName ?? t('sent', { when: format.relativeTime(new Date(request.createdAt), now) })
  return (
    <li className="flex items-center gap-3 border-b border-border py-2.5 last:border-b-0">
      <PersonAvatar nickname={request.nickname} displayName={request.displayName} avatarPath={request.avatarPath} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-semibold">@{request.nickname}</span>
        <span className="block truncate text-xs text-text-muted">{sub}</span>
      </span>
      {children}
    </li>
  )
}

/** Requests others sent to me: accept or decline. */
export function IncomingRequests({
  requests,
  onAccept,
  onDecline,
}: {
  requests: FriendRequest[]
  onAccept: (request: FriendRequest) => void
  onDecline: (request: FriendRequest) => void
}) {
  const t = useTranslations('friends.requests')
  if (requests.length === 0) return <p className="py-3 text-sm text-text-muted">{t('incomingEmpty')}</p>
  return (
    <ul>
      {requests.map((request) => (
        <RequestRow key={request.id} request={request}>
          <Button
            size="default"
            onClick={() => onAccept(request)}
            aria-label={t('acceptLabel', { nickname: request.nickname })}
          >
            {t('accept')}
          </Button>
          <Button
            variant="outline"
            size="icon"
            onClick={() => onDecline(request)}
            aria-label={t('declineLabel', { nickname: request.nickname })}
            title={t('decline')}
          >
            <X aria-hidden="true" />
          </Button>
        </RequestRow>
      ))}
    </ul>
  )
}

/** Requests I sent that are still pending: cancel. */
export function OutgoingRequests({
  requests,
  onCancel,
}: {
  requests: FriendRequest[]
  onCancel: (request: FriendRequest) => void
}) {
  const t = useTranslations('friends.requests')
  if (requests.length === 0) return <p className="py-3 text-sm text-text-muted">{t('outgoingEmpty')}</p>
  return (
    <ul>
      {requests.map((request) => (
        <RequestRow key={request.id} request={request}>
          <Button
            variant="outline"
            onClick={() => onCancel(request)}
            aria-label={t('cancelLabel', { nickname: request.nickname })}
          >
            {t('cancel')}
          </Button>
        </RequestRow>
      ))}
    </ul>
  )
}
