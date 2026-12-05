import { createBrowserApiClient } from '@/lib/api/browser'
import { SEARCH_LIMIT } from '@/lib/friends/rules'
import {
  parseCreated,
  parseFriends,
  parseRequests,
  parseSearch,
  type Friend,
  type FriendRequest,
  type SearchResult,
} from './schema'

export type Box = 'incoming' | 'outgoing'

/** Browser calls to the friends endpoints (doc 03). The server decides who the caller is and what they may see. */
export async function fetchFriends(signal?: AbortSignal): Promise<Friend[]> {
  const payload = await createBrowserApiClient().get<unknown>('/v1/friends', signal ? { signal } : undefined)
  return parseFriends(payload)
}

export async function fetchRequests(box: Box, signal?: AbortSignal): Promise<FriendRequest[]> {
  const payload = await createBrowserApiClient().get<unknown>('/v1/friend-requests', {
    query: { box },
    ...(signal ? { signal } : {}),
  })
  return parseRequests(payload)
}

export async function searchUsers(query: string, signal?: AbortSignal): Promise<SearchResult[]> {
  const payload = await createBrowserApiClient().get<unknown>('/v1/users/search', {
    query: { q: query, limit: SEARCH_LIMIT },
    ...(signal ? { signal } : {}),
  })
  return parseSearch(payload)
}

export async function sendRequest(nickname: string): Promise<{ requestId: string; created: boolean }> {
  return parseCreated(await createBrowserApiClient().post<unknown>('/v1/friend-requests', { nickname }))
}

export async function respondToRequest(action: 'accept' | 'decline' | 'cancel', requestId: string): Promise<void> {
  await createBrowserApiClient().post<void>(`/v1/friend-requests/${encodeURIComponent(requestId)}/${action}`)
}

export async function removeFriend(nickname: string): Promise<void> {
  await createBrowserApiClient().delete<void>(`/v1/friends/${encodeURIComponent(nickname)}`)
}
