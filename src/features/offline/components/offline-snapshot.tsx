'use client'

import { useEffect } from 'react'
import { saveSnapshot, type SnapshotName } from '@/lib/offline/snapshots'
import { useOffline } from '../context'

/**
 * Renders nothing. Stores the data a server page just loaded as the signed-in user's last-known copy, so the same
 * screen can work offline later. Waits until the device is scoped to this account (never writes before a wipe).
 */
export function OfflineSnapshot({ name, data }: { name: SnapshotName; data: unknown }) {
  const offline = useOffline()
  const ready = offline?.ready ?? false
  const db = offline?.db ?? null
  const userId = offline?.userId
  const json = JSON.stringify(data)
  useEffect(() => {
    if (!ready || !db || !userId) return
    void saveSnapshot(db, userId, name, JSON.parse(json) as unknown, Date.now())
  }, [ready, db, userId, name, json])
  return null
}
