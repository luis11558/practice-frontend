'use client'

import { useEffect, useRef, useState } from 'react'

/** Follows `value` only after it stopped changing for `ms`. */
export function useDebouncedValue<T>(value: T, ms: number): T {
  const [debounced, setDebounced] = useState(value)
  useEffect(() => {
    const id = window.setTimeout(() => setDebounced(value), ms)
    return () => window.clearTimeout(id)
  }, [value, ms])
  return debounced
}

/** Follows `value`, but at most once per `ms` (the last value always lands). For `aria-live` regions. */
export function useThrottledValue<T>(value: T, ms: number): T {
  const [throttled, setThrottled] = useState(value)
  const lastRun = useRef(0)
  useEffect(() => {
    const wait = Math.max(0, lastRun.current + ms - Date.now())
    const id = window.setTimeout(() => {
      lastRun.current = Date.now()
      setThrottled(value)
    }, wait)
    return () => window.clearTimeout(id)
  }, [value, ms])
  return throttled
}
