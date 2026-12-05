import { describe, expect, it } from 'vitest'
import { backoffDelayMs, BACKOFF_MAX_MS } from './backoff'

describe('backoffDelayMs', () => {
  it('doubles from 1 s and is capped at 5 minutes (no jitter at the ceiling: random = 1)', () => {
    const ceiling = (failures: number) => backoffDelayMs(failures, () => 1)
    expect([1, 2, 3, 4, 5].map(ceiling)).toEqual([1000, 2000, 4000, 8000, 16000])
    expect(ceiling(9)).toBe(256_000)
    expect(ceiling(10)).toBe(BACKOFF_MAX_MS)
    expect(ceiling(100)).toBe(BACKOFF_MAX_MS)
  })

  it('spreads retries over [ceiling / 2, ceiling] with jitter', () => {
    expect(backoffDelayMs(3, () => 0)).toBe(2000)
    expect(backoffDelayMs(3, () => 0.5)).toBe(3000)
    expect(backoffDelayMs(3, () => 0.999)).toBeLessThanOrEqual(4000)
    for (let i = 0; i < 50; i++) {
      const delay = backoffDelayMs(6)
      expect(delay).toBeGreaterThanOrEqual(16_000)
      expect(delay).toBeLessThanOrEqual(32_000)
    }
  })

  it('treats 0 or negative failures as the first one', () => {
    expect(backoffDelayMs(0, () => 1)).toBe(1000)
    expect(backoffDelayMs(-4, () => 1)).toBe(1000)
  })
})
