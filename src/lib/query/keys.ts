/** Central query-key factory. Add one entry per resource as the features land. */
export const queryKeys = {
  me: ['me'] as const,
  instruments: ['instruments'] as const,
  dashboard: ['dashboard'] as const,
  friends: ['friends'] as const,
  friendRequestsAll: ['friend-requests'] as const,
  friendRequests: (box: 'incoming' | 'outgoing') => ['friend-requests', box] as const,
  friendSearchAll: ['friend-search'] as const,
  friendSearch: (query: string) => ['friend-search', query] as const,
  stats: (filters: { period: string; from: string | null; to: string | null; instrumentId: string | null }) =>
    ['stats', filters.period, filters.from, filters.to, filters.instrumentId] as const,
}
