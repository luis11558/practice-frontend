import { z } from 'zod'

const text = z.string().nullable()
const count = z.number().int().nonnegative()

const friendWire = z.object({
  nickname: z.string(),
  display_name: text,
  avatar_path: text,
  primary_instrument: text,
  friends_since: z.string(),
  stats_visible: z.boolean(),
  current_streak: count.nullable(),
  recent_seconds: count.nullable(),
  recent_sessions: count.nullable(),
})

const searchWire = z.object({
  nickname: z.string(),
  display_name: text,
  avatar_path: text,
  primary_instrument: text,
  relationship: z.enum(['none', 'friend', 'outgoing', 'incoming']),
  request_id: z.string().nullable(),
})

const requestWire = z.object({
  id: z.string(),
  nickname: z.string(),
  display_name: text,
  avatar_path: text,
  created_at: z.string(),
})

const createdWire = z.object({ request_id: z.string(), created: z.boolean() })

export type Friend = {
  nickname: string
  displayName: string | null
  avatarPath: string | null
  primaryInstrument: string | null
  friendsSince: string
  /** `false`: the friend's stats visibility hides the three numbers below (they are `null`, never 0). */
  statsVisible: boolean
  currentStreak: number | null
  recentSeconds: number | null
  recentSessions: number | null
}

export type Relationship = 'none' | 'friend' | 'outgoing' | 'incoming'

export type SearchResult = {
  nickname: string
  displayName: string | null
  avatarPath: string | null
  primaryInstrument: string | null
  relationship: Relationship
  requestId: string | null
}

export type FriendRequest = {
  id: string
  nickname: string
  displayName: string | null
  avatarPath: string | null
  createdAt: string
}

/** Wire (snake_case) → view models. A malformed payload throws → the screen shows its error state. */
export function parseFriends(payload: unknown): Friend[] {
  return z
    .array(friendWire)
    .parse(payload)
    .map((f) => ({
      nickname: f.nickname,
      displayName: f.display_name,
      avatarPath: f.avatar_path,
      primaryInstrument: f.primary_instrument,
      friendsSince: f.friends_since,
      statsVisible: f.stats_visible,
      currentStreak: f.current_streak,
      recentSeconds: f.recent_seconds,
      recentSessions: f.recent_sessions,
    }))
}

export function parseSearch(payload: unknown): SearchResult[] {
  return z
    .array(searchWire)
    .parse(payload)
    .map((r) => ({
      nickname: r.nickname,
      displayName: r.display_name,
      avatarPath: r.avatar_path,
      primaryInstrument: r.primary_instrument,
      relationship: r.relationship,
      requestId: r.request_id,
    }))
}

export function parseRequests(payload: unknown): FriendRequest[] {
  return z
    .array(requestWire)
    .parse(payload)
    .map((r) => ({
      id: r.id,
      nickname: r.nickname,
      displayName: r.display_name,
      avatarPath: r.avatar_path,
      createdAt: r.created_at,
    }))
}

export function parseCreated(payload: unknown): { requestId: string; created: boolean } {
  const created = createdWire.parse(payload)
  return { requestId: created.request_id, created: created.created }
}
