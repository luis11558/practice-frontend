'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { browserDeps, MicError, startTuner, type Frame, type TunerSession } from '@/lib/tuner/engine'
import { initialMicState, micBlocker, type MicProblem } from '@/lib/tuner/permission'
import { createStabilizer, type Stable } from '@/lib/tuner/stabilizer'

/** `checking` only until the first effect has looked at the browser; `ended` = the device went away. */
export type TunerPhase = 'checking' | 'prompt' | 'requesting' | 'listening' | 'ended' | MicProblem

/** `at` is `performance.now()` when the frame was analysed. */
export type Heard = Stable & { level: number; at: number }

/** What the browser can do, without touching the microphone (no prompt). */
async function probe(): Promise<TunerPhase> {
  const blocker = micBlocker({
    isSecureContext: window.isSecureContext,
    hasGetUserMedia: typeof navigator.mediaDevices?.getUserMedia === 'function',
    hasAudioContext: typeof window.AudioContext === 'function' || 'webkitAudioContext' in window,
  })
  if (blocker) return blocker
  let permission: PermissionState | null = null
  try {
    permission = (await navigator.permissions.query({ name: 'microphone' as PermissionName })).state
  } catch {
    // Safari / Firefox: no microphone permission query. We simply find out when asking.
  }
  let inputs: number | null = null
  try {
    inputs = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'audioinput').length
  } catch {
    // leave unknown
  }
  return initialMicState(permission, inputs)
}

/**
 * Microphone lifecycle for the tuner. The microphone is only requested by `start()` (a click), never on mount.
 * Everything is released on `stop()`, when the page goes to the background and on unmount.
 */
export function useTuner(onHeard?: (heard: Heard | null) => void) {
  const [phase, setPhase] = useState<TunerPhase>('checking')
  const [heard, setHeard] = useState<Heard | null>(null)
  const session = useRef<TunerSession | null>(null)
  const stabilizer = useRef(createStabilizer())
  const callback = useRef(onHeard)
  useEffect(() => {
    callback.current = onHeard
  })

  useEffect(() => {
    let cancelled = false
    void probe().then((next) => {
      if (!cancelled) setPhase((current) => (current === 'checking' ? next : current))
    })
    return () => {
      cancelled = true
    }
  }, [])

  const release = useCallback(() => {
    session.current?.stop()
    session.current = null
    stabilizer.current.reset()
    setHeard(null)
  }, [])

  const onFrame = useCallback((frame: Frame) => {
    const at = performance.now()
    const stable = stabilizer.current.push(frame.pitch?.frequency ?? null, at)
    const next = stable ? { ...stable, level: frame.level, at } : null
    setHeard(next)
    callback.current?.(next)
  }, [])

  const start = useCallback(async () => {
    if (session.current) return
    setPhase('requesting')
    try {
      const next = await startTuner(browserDeps(), onFrame, () => {
        session.current = null
        setHeard(null)
        setPhase('ended')
      })
      session.current = next
      setPhase('listening')
    } catch (error) {
      setPhase(error instanceof MicError ? error.problem : 'error')
    }
  }, [onFrame])

  const stop = useCallback(() => {
    release()
    setPhase('prompt')
  }, [release])

  // Background / unmount: release the microphone.
  useEffect(() => {
    const onHidden = () => {
      if (document.visibilityState === 'hidden' && session.current) {
        release()
        setPhase('prompt')
      }
    }
    document.addEventListener('visibilitychange', onHidden)
    return () => {
      document.removeEventListener('visibilitychange', onHidden)
      session.current?.stop()
      session.current = null
    }
  }, [release])

  return { phase, heard, start, stop }
}
