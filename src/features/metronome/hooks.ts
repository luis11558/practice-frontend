'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { MetronomeEngine, createWorkerTicker, type EngineContext } from '@/lib/metronome/engine'
import { clampBpm, registerTap, resizeAccents, tapBpm, type MetronomeSettings } from '@/lib/metronome/rules'
import { createClient } from '@/lib/supabase/client'

export type BeatPosition = { beat: number; sub: number } | null
export type AudioProblem = 'unsupported' | 'blocked' | null

function newEngine(settings: MetronomeSettings): MetronomeEngine {
  return new MetronomeEngine(
    {
      createContext: () => {
        const Ctor =
          window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
        if (!Ctor) throw new TypeError('Web Audio is not supported')
        return new Ctor({ latencyHint: 'interactive' }) as EngineContext
      },
      createTicker: createWorkerTicker,
      isHidden: () => document.visibilityState === 'hidden',
    },
    settings,
  )
}

/**
 * Metronome state + audio engine. The engine (and AudioContext) is only created by `toggle()`, which runs from a
 * click or key press (browser autoplay policy), never on mount.
 */
export function useMetronome(initial: MetronomeSettings) {
  const [settings, setSettings] = useState(initial)
  const [running, setRunning] = useState(false)
  const [position, setPosition] = useState<BeatPosition>(null)
  const [problem, setProblem] = useState<AudioProblem>(null)
  const engine = useRef<MetronomeEngine | null>(null)
  const settingsRef = useRef(settings)
  const taps = useRef<number[]>([])

  useEffect(() => {
    settingsRef.current = settings
    engine.current?.setSettings(settings)
  }, [settings])

  const update = useCallback((patch: Partial<MetronomeSettings>) => {
    setSettings((current) => {
      const next = { ...current, ...patch }
      next.bpm = clampBpm(next.bpm)
      next.accents = resizeAccents(next.accents, next.beats, next.unit)
      return next
    })
  }, [])

  const start = useCallback(async () => {
    try {
      engine.current ??= newEngine(settingsRef.current)
      engine.current.setSettings(settingsRef.current)
      await engine.current.start()
      // `navigator.audioSession`: lets iOS play through the silent switch where supported.
      const session = (navigator as unknown as { audioSession?: { type: string } }).audioSession
      if (session) session.type = 'playback'
      setProblem(null)
      setRunning(true)
    } catch (error) {
      setProblem(error instanceof TypeError ? 'unsupported' : 'blocked')
      setRunning(false)
    }
  }, [])

  const stop = useCallback(() => {
    engine.current?.stop()
    setRunning(false)
    setPosition(null)
  }, [])

  const toggle = useCallback(() => {
    if (engine.current?.isRunning) stop()
    else void start()
  }, [start, stop])

  const tap = useCallback(() => {
    taps.current = registerTap(taps.current, performance.now())
    const bpm = tapBpm(taps.current)
    if (bpm !== null) update({ bpm })
  }, [update])

  // Visual beat: poll the audio clock on animation frames (they pause in hidden tabs, the sound does not).
  useEffect(() => {
    if (!running) return
    let frame = 0
    let last: BeatPosition = null
    const loop = () => {
      const tick = engine.current?.visualTick() ?? null
      const next = tick ? { beat: tick.beat, sub: tick.sub } : null
      if (next?.beat !== last?.beat || next?.sub !== last?.sub) {
        last = next
        setPosition(next)
      }
      frame = requestAnimationFrame(loop)
    }
    frame = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(frame)
  }, [running])

  // Release the AudioContext when leaving the page.
  useEffect(
    () => () => {
      void engine.current?.dispose()
      engine.current = null
    },
    [],
  )

  return { settings, update, running, position, problem, toggle, tap }
}

export type SaveState = 'idle' | 'saving' | 'saved' | 'error'

const SAVE_DELAY_MS = 800

/** Debounced write of the settings to `practice_preferences.metronome` under RLS. Flushes on unmount / page hide. */
export function usePersistedSettings(userId: string, settings: MetronomeSettings, initial: MetronomeSettings) {
  const [state, setState] = useState<SaveState>('idle')
  const saved = useRef(JSON.stringify(initial))
  const latest = useRef(settings)
  useEffect(() => {
    latest.current = settings
  }, [settings])

  const flush = useCallback(async () => {
    const body = JSON.stringify(latest.current)
    if (body === saved.current) return
    setState('saving')
    try {
      const { error } = await createClient()
        .from('practice_preferences')
        .update({ metronome: latest.current })
        .eq('user_id', userId)
      if (error) throw error
      saved.current = body
      setState('saved')
    } catch {
      setState('error')
    }
  }, [userId])

  useEffect(() => {
    if (JSON.stringify(settings) === saved.current) return
    const id = window.setTimeout(() => void flush(), SAVE_DELAY_MS)
    return () => window.clearTimeout(id)
  }, [settings, flush])

  useEffect(() => {
    const onHide = () => void flush()
    window.addEventListener('pagehide', onHide)
    return () => {
      window.removeEventListener('pagehide', onHide)
      void flush()
    }
  }, [flush])

  return state
}
