'use client'

import { Check, Search, X } from 'lucide-react'
import { useId, useState } from 'react'
import { useTranslations } from 'next-intl'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useFriendSearch } from '../hooks'
import type { SearchResult } from '../schema'
import { PersonAvatar } from './person-avatar'

type Props = {
  onSend: (nickname: string) => void
  onAccept: (target: { id: string; nickname: string }) => void
}

/** Nickname search with a debounce; every result shows the action that fits its relationship with me. */
export function FriendSearch({ onSend, onAccept }: Props) {
  const t = useTranslations('friends.search')
  const [raw, setRaw] = useState('')
  const hintId = useId()
  const { query, issue, waiting, result } = useFriendSearch(raw)
  const typed = raw.trim() !== ''
  const rows = result.data ?? []

  return (
    <div className="max-w-xl">
      <div className="relative">
        <Search
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2 text-text-muted"
        />
        <Input
          type="search"
          role="searchbox"
          value={raw}
          onChange={(event) => setRaw(event.target.value)}
          placeholder={t('placeholder')}
          aria-label={t('label')}
          aria-describedby={hintId}
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          maxLength={40}
          className="pr-11 pl-10 [&::-webkit-search-cancel-button]:hidden"
        />
        {typed ? (
          <Button
            variant="ghost"
            size="icon"
            aria-label={t('clear')}
            className="absolute top-0 right-0"
            onClick={() => setRaw('')}
          >
            <X aria-hidden="true" />
          </Button>
        ) : null}
      </div>
      <p id={hintId} className="mt-1.5 text-xs text-text-muted">
        {t('hint')}
      </p>

      {typed && issue === 'format' && !waiting ? <p className="mt-3 text-sm text-text-muted">{t('format')}</p> : null}

      {typed && issue === null ? (
        <section
          aria-label={t('resultsFor', { query })}
          aria-busy={waiting || result.isFetching}
          className="mt-3 rounded-card border border-border bg-surface p-1.5 shadow-card"
        >
          <p className="px-2.5 pt-1.5 pb-1 text-xs text-text-muted" role="status">
            {waiting || result.isPending ? t('searching') : result.isError ? '' : t('count', { count: rows.length })}
          </p>
          {result.isError ? (
            <div className="flex items-center gap-3 px-2.5 py-2 text-sm">
              <span className="flex-1">{t('error')}</span>
              <Button variant="outline" onClick={() => void result.refetch()} disabled={result.isFetching}>
                {t('retry')}
              </Button>
            </div>
          ) : null}
          {!waiting && result.isSuccess && rows.length === 0 ? (
            <p className="px-2.5 py-3 text-sm text-text-muted">{t('none')}</p>
          ) : null}
          {rows.length > 0 ? (
            <ul>
              {rows.map((row) => (
                <ResultRow key={row.nickname} row={row} onSend={onSend} onAccept={onAccept} />
              ))}
            </ul>
          ) : null}
        </section>
      ) : null}
    </div>
  )
}

function ResultRow({ row, onSend, onAccept }: { row: SearchResult } & Props) {
  const t = useTranslations('friends.search')
  const sub = [row.displayName, row.primaryInstrument].filter(Boolean).join(' · ')
  return (
    <li className="flex items-center gap-3 rounded-lg px-2.5 py-2">
      <PersonAvatar
        nickname={row.nickname}
        displayName={row.displayName}
        avatarPath={row.avatarPath}
        className="size-9"
      />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-semibold">@{row.nickname}</span>
        {sub ? <span className="block truncate text-xs text-text-muted">{sub}</span> : null}
      </span>
      {row.relationship === 'none' ? (
        <Button onClick={() => onSend(row.nickname)} aria-label={t('sendLabel', { nickname: row.nickname })}>
          {t('send')}
        </Button>
      ) : null}
      {row.relationship === 'outgoing' ? <span className="text-sm text-text-muted">{t('sent')}</span> : null}
      {row.relationship === 'incoming' && row.requestId ? (
        <Button
          onClick={() => onAccept({ id: row.requestId ?? '', nickname: row.nickname })}
          aria-label={t('acceptLabel', { nickname: row.nickname })}
        >
          {t('accept')}
        </Button>
      ) : null}
      {row.relationship === 'friend' ? (
        <span className="inline-flex items-center gap-1.5 rounded-full bg-capri-50 px-2.5 py-1 text-xs font-semibold text-capri-dark">
          <Check aria-hidden="true" className="size-3.5" />
          {t('friend')}
        </span>
      ) : null}
    </li>
  )
}
