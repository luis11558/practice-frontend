'use client'

import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query'
import { useDebouncedValue } from '@/lib/hooks/timing'
import { normalizeSearch, SEARCH_DEBOUNCE_MS, searchIssue, type SearchIssue } from '@/lib/friends/rules'
import { queryKeys } from '@/lib/query/keys'
import { fetchFriends, fetchRequests, removeFriend, respondToRequest, searchUsers, sendRequest, type Box } from './data'
import type { Friend, FriendRequest, Relationship, SearchResult } from './schema'

/** Re-read on mount: the other person may have acted since the last visit. */
export function useFriends() {
  return useQuery({
    queryKey: queryKeys.friends,
    queryFn: ({ signal }) => fetchFriends(signal),
    staleTime: 0,
    refetchOnMount: 'always',
  })
}

export function useRequests(box: Box, options: { staleTime?: number } = {}) {
  return useQuery({
    queryKey: queryKeys.friendRequests(box),
    queryFn: ({ signal }) => fetchRequests(box, signal),
    staleTime: options.staleTime ?? 0,
    refetchOnMount: options.staleTime === undefined ? 'always' : true,
  })
}

/** Debounced nickname search. Nothing is sent below 3 valid characters. */
export function useFriendSearch(raw: string) {
  const debounced = useDebouncedValue(raw, SEARCH_DEBOUNCE_MS)
  const query = normalizeSearch(debounced)
  const issue: SearchIssue | null = searchIssue(query)
  const result = useQuery({
    queryKey: queryKeys.friendSearch(query),
    queryFn: ({ signal }) => searchUsers(query, signal),
    enabled: issue === null,
    staleTime: 10_000,
  })
  return {
    query,
    issue,
    /** The user typed something the debounce has not caught up with yet. */
    waiting: normalizeSearch(raw) !== query,
    result,
  }
}

type SearchSnapshot = [readonly unknown[], SearchResult[] | undefined][]

function patchSearch(client: QueryClient, nickname: string, relationship: Relationship): SearchSnapshot {
  const snapshot = client.getQueriesData<SearchResult[]>({ queryKey: queryKeys.friendSearchAll })
  client.setQueriesData<SearchResult[]>({ queryKey: queryKeys.friendSearchAll }, (rows) =>
    rows?.map((row) => (row.nickname === nickname ? { ...row, relationship } : row)),
  )
  return snapshot
}

function restoreSearch(client: QueryClient, snapshot: SearchSnapshot | undefined) {
  for (const [key, rows] of snapshot ?? []) client.setQueryData(key, rows)
}

/**
 * Every action updates the screen first and rolls back if the server refuses; whatever the outcome, the
 * affected lists are read again so the screen ends up showing what the database says.
 */
export function useFriendActions(onError: (error: unknown) => void) {
  const client = useQueryClient()
  const refresh = () =>
    Promise.all([
      client.invalidateQueries({ queryKey: queryKeys.friends }),
      client.invalidateQueries({ queryKey: queryKeys.friendRequestsAll }),
      client.invalidateQueries({ queryKey: queryKeys.friendSearchAll }),
    ])

  const dropRequest = async (box: Box, id: string) => {
    const key = queryKeys.friendRequests(box)
    await client.cancelQueries({ queryKey: key })
    const previous = client.getQueryData<FriendRequest[]>(key)
    client.setQueryData<FriendRequest[]>(key, (rows) => rows?.filter((row) => row.id !== id))
    return previous
  }

  const send = useMutation({
    mutationFn: (nickname: string) => sendRequest(nickname),
    onMutate: async (nickname) => {
      await client.cancelQueries({ queryKey: queryKeys.friendSearchAll })
      return { search: patchSearch(client, nickname, 'outgoing') }
    },
    onError: (error, _nickname, context) => {
      restoreSearch(client, context?.search)
      onError(error)
    },
    onSettled: refresh,
  })

  const respond = (action: 'accept' | 'decline' | 'cancel', box: Box) => ({
    mutationFn: (target: { id: string; nickname: string }) => respondToRequest(action, target.id),
    onMutate: async (target: { id: string; nickname: string }) => {
      const previous = await dropRequest(box, target.id)
      const search = patchSearch(client, target.nickname, action === 'accept' ? 'friend' : 'none')
      return { previous, search }
    },
    onError: (
      error: unknown,
      _target: { id: string; nickname: string },
      context: { previous: FriendRequest[] | undefined; search: SearchSnapshot } | undefined,
    ) => {
      if (context?.previous) client.setQueryData(queryKeys.friendRequests(box), context.previous)
      restoreSearch(client, context?.search)
      onError(error)
    },
    onSettled: refresh,
  })

  const accept = useMutation(respond('accept', 'incoming'))
  const decline = useMutation(respond('decline', 'incoming'))
  const cancel = useMutation(respond('cancel', 'outgoing'))

  const remove = useMutation({
    mutationFn: (nickname: string) => removeFriend(nickname),
    onMutate: async (nickname) => {
      await client.cancelQueries({ queryKey: queryKeys.friends })
      const previous = client.getQueryData<Friend[]>(queryKeys.friends)
      client.setQueryData<Friend[]>(queryKeys.friends, (rows) => rows?.filter((row) => row.nickname !== nickname))
      return { previous, search: patchSearch(client, nickname, 'none') }
    },
    onError: (error, _nickname, context) => {
      if (context?.previous) client.setQueryData(queryKeys.friends, context.previous)
      restoreSearch(client, context?.search)
      onError(error)
    },
    onSettled: refresh,
  })

  return { send, accept, decline, cancel, remove }
}
