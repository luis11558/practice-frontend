'use client'

import { Flame, Lock } from 'lucide-react'
import Link from 'next/link'
import { useTranslations } from 'next-intl'
import { formatTotal } from '@/lib/home/rules'
import type { Friend } from '../schema'
import { PersonAvatar } from './person-avatar'
import { RemoveFriendDialog } from './remove-friend-dialog'

/**
 * One friend: photo, nickname, primary instrument, streak and last-7-days time, as far as that friend's privacy
 * allows (`statsVisible = false` → a pill, never fake zeros). The card links to the public profile.
 */
export function FriendCard({ friend, onRemove }: { friend: Friend; onRemove: () => void }) {
  const t = useTranslations('friends.card')
  const sub = [friend.displayName, friend.primaryInstrument].filter(Boolean).join(' · ')

  return (
    <li className="flex items-center rounded-card border border-border bg-surface shadow-card">
      <Link
        href={`/u/${friend.nickname}`}
        className="flex min-h-11 min-w-0 flex-1 items-center gap-3 rounded-card p-3.5 outline-none hover:bg-surface-2 focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none"
      >
        <PersonAvatar nickname={friend.nickname} displayName={friend.displayName} avatarPath={friend.avatarPath} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-semibold">@{friend.nickname}</span>
          {sub ? <span className="mt-0.5 block truncate text-xs text-text-muted">{sub}</span> : null}
        </span>
        <span className="shrink-0 text-right text-xs text-text-muted">
          {friend.statsVisible && friend.currentStreak !== null && friend.recentSeconds !== null ? (
            <>
              {friend.currentStreak > 0 ? (
                <b className="flex items-center justify-end gap-1 text-sm font-semibold text-foreground">
                  <Flame aria-hidden="true" className="size-4 text-warning" />
                  <span className="font-mono tabular-nums">{friend.currentStreak}</span>
                  <span className="sr-only">{t('streakUnit', { count: friend.currentStreak })}</span>
                </b>
              ) : (
                <b className="block text-sm font-semibold text-foreground">{t('noStreak')}</b>
              )}
              <span>
                <span className="font-mono tabular-nums">{formatTotal(friend.recentSeconds)}</span> · {t('sevenDays')}
              </span>
            </>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-surface-2 px-2.5 py-1 font-semibold text-text-muted">
              <Lock aria-hidden="true" className="size-3.5" />
              {t('statsHidden')}
            </span>
          )}
        </span>
      </Link>
      <RemoveFriendDialog nickname={friend.nickname} onConfirm={onRemove} />
    </li>
  )
}
