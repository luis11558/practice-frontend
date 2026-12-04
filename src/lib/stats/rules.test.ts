import { describe, expect, it } from 'vitest'
import {
  axisMax,
  barPercent,
  bucketLabel,
  customRangeError,
  deltaTone,
  formatDeltaPct,
  formatFocus,
  formatSigned,
  heatGrid,
  moveIndex,
  sharePercent,
  statsQueryParams,
  type StatsFilters,
} from './rules'

const base: StatsFilters = { period: '30d', from: null, to: null, instrumentId: null }

describe('statsQueryParams', () => {
  it('sends only the period for fixed periods', () => {
    expect(statsQueryParams(base)).toEqual({ period: '30d' })
    expect(statsQueryParams({ ...base, period: 'all', from: '2026-01-01', to: '2026-02-01' })).toEqual({
      period: 'all',
    })
  })

  it('sends from/to only for custom, and the instrument when chosen', () => {
    expect(statsQueryParams({ period: 'custom', from: '2026-01-01', to: '2026-02-01', instrumentId: 'abc' })).toEqual({
      period: 'custom',
      from: '2026-01-01',
      to: '2026-02-01',
      instrument_id: 'abc',
    })
  })
})

describe('customRangeError', () => {
  const today = '2026-12-04'
  it('accepts a valid range, including a single day and today', () => {
    expect(customRangeError('2026-01-01', '2026-03-01', today)).toBeNull()
    expect(customRangeError('2026-12-04', '2026-12-04', today)).toBeNull()
  })
  it('flags incomplete, inverted, future and too long ranges', () => {
    expect(customRangeError('', '2026-03-01', today)).toBe('incomplete')
    expect(customRangeError('2026-01-01', '', today)).toBe('incomplete')
    expect(customRangeError('2026-03-02', '2026-03-01', today)).toBe('order')
    expect(customRangeError('2026-12-01', '2026-12-05', today)).toBe('future')
    expect(customRangeError('2016-01-01', '2026-12-04', today)).toBe('tooLong')
    expect(customRangeError('1999-12-31', '2000-01-05', today)).toBe('tooLong')
  })
  it('allows exactly 3660 days and rejects one more', () => {
    expect(customRangeError('2016-11-27', '2026-12-04', today)).toBeNull()
    expect(customRangeError('2016-11-26', '2026-12-04', today)).toBe('tooLong')
  })
})

describe('axisMax / barPercent', () => {
  it('rounds up to a readable axis in time units', () => {
    expect(axisMax(0)).toBe(900)
    expect(axisMax(600)).toBe(900)
    expect(axisMax(2400)).toBe(2700)
    expect(axisMax(3600)).toBe(3600)
    expect(axisMax(4000)).toBe(5400)
    expect(axisMax(7200 + 1)).toBe(10_800)
    expect(axisMax(36_000)).toBe(36_000)
    expect(axisMax(40_000)).toBe(43_200)
  })
  it('never lets a bar exceed the axis', () => {
    expect(barPercent(0, 900)).toBe(0)
    expect(barPercent(450, 900)).toBe(50)
    expect(barPercent(5000, 900)).toBe(100)
    expect(barPercent(10, 0)).toBe(0)
  })
})

describe('formatDeltaPct / deltaTone', () => {
  it('shows a signed percentage, or nothing when there is no base to compare with', () => {
    expect(formatDeltaPct(12, 'en')).toBe('+12%')
    expect(formatDeltaPct(-50, 'en')).toBe('-50%')
    expect(formatDeltaPct(0, 'en')).toBe('0%')
    expect(formatDeltaPct(null, 'en')).toBeNull()
    expect(formatDeltaPct(12.5, 'es')).toContain('12,5')
  })
  it('classifies the direction', () => {
    expect(deltaTone(5)).toBe('up')
    expect(deltaTone(-5)).toBe('down')
    expect(deltaTone(0)).toBe('flat')
    expect(deltaTone(null)).toBe('flat')
  })
})

describe('formatSigned', () => {
  it('signs positive and negative whole numbers and leaves zero bare', () => {
    expect(formatSigned(3, 'en')).toBe('+3')
    expect(formatSigned(-2, 'es')).toBe('-2')
    expect(formatSigned(0, 'en')).toBe('0')
  })
})

describe('bucketLabel', () => {
  it('labels days, weeks and months in the viewer locale without shifting the date', () => {
    expect(bucketLabel('2026-12-04', 'day', 'en')).toBe('Dec 4')
    expect(bucketLabel('2026-11-30', 'week', 'en')).toBe('Nov 30')
    expect(bucketLabel('2026-12-01', 'month', 'en')).toBe('Dec 2026')
    expect(bucketLabel('2026-12-01', 'month', 'es')).toMatch(/dic/i)
  })
})

describe('formatFocus / sharePercent', () => {
  it('formats one decimal in the locale', () => {
    expect(formatFocus(3.55, 'en')).toBe('3.6')
    expect(formatFocus(3.5, 'es')).toBe('3,5')
    expect(formatFocus(4, 'en')).toBe('4.0')
  })
  it('computes whole-number shares and is safe on empty totals', () => {
    expect(sharePercent(1, 3)).toBe(33)
    expect(sharePercent(0, 0)).toBe(0)
    expect(sharePercent(3, 3)).toBe(100)
  })
})

describe('heatGrid', () => {
  it('lays days out column-major: one column per week, seven rows', () => {
    const grid = heatGrid('2026-11-30', '2026-12-10', 'en')
    expect(grid.cells).toHaveLength(11)
    expect(grid.cells[0]).toMatchObject({ date: '2026-11-30', col: 0, row: 0 })
    expect(grid.cells[6]).toMatchObject({ date: '2026-12-06', col: 0, row: 6 })
    expect(grid.cells[7]).toMatchObject({ date: '2026-12-07', col: 1, row: 0 })
    expect(grid.cells[10]).toMatchObject({ date: '2026-12-10', col: 1, row: 3 })
    expect(grid.columns).toBe(2)
  })
  it('labels the column where a month first appears', () => {
    const grid = heatGrid('2026-11-30', '2026-12-31', 'en')
    expect(grid.months[0]).toEqual({ col: 0, label: 'Nov' })
    expect(grid.months[1]).toEqual({ col: 1, label: 'Dec' })
  })
  it('handles a year-long window', () => {
    const grid = heatGrid('2025-12-01', '2026-12-04', 'en')
    expect(grid.columns).toBe(53)
    expect(grid.cells.at(-1)?.date).toBe('2026-12-04')
  })
})

describe('moveIndex', () => {
  it('moves by week with left/right and by day with up/down inside the grid', () => {
    expect(moveIndex(10, 'ArrowRight', 30, 7)).toBe(17)
    expect(moveIndex(10, 'ArrowLeft', 30, 7)).toBe(3)
    expect(moveIndex(10, 'ArrowDown', 30, 7)).toBe(11)
    expect(moveIndex(10, 'ArrowUp', 30, 7)).toBe(9)
  })
  it('clamps at the edges and supports Home/End', () => {
    expect(moveIndex(2, 'ArrowLeft', 30, 7)).toBe(2)
    expect(moveIndex(28, 'ArrowRight', 30, 7)).toBe(28)
    expect(moveIndex(10, 'Home', 30, 7)).toBe(0)
    expect(moveIndex(10, 'End', 30, 7)).toBe(29)
    expect(moveIndex(10, 'a', 30, 7)).toBeNull()
  })
  it('moves one step at a time in a one-row chart', () => {
    expect(moveIndex(4, 'ArrowRight', 10, 1)).toBe(5)
    expect(moveIndex(4, 'ArrowLeft', 10, 1)).toBe(3)
  })
})
