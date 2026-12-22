import { afterEach, describe, expect, it, vi } from 'vitest'
import { addDays, dayToDate, formatDay, isDay, today, toDay, weekStart } from './dates'

afterEach(() => vi.useRealTimers())

describe('days', () => {
  it('uses the local calendar, never UTC', () => {
    vi.useFakeTimers()
    for (const [h, m] of [[0, 1], [12, 0], [23, 59]] as const) {
      vi.setSystemTime(new Date(2026, 11, 22, h, m))
      expect(today()).toBe('2026-12-22')
    }
  })
  it('adds days across months, years and leap days', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29')
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28')
  })
  it('round-trips every day of a year', () => {
    let day = '2026-01-01'
    for (let i = 0; i < 365; i++) {
      expect(toDay(dayToDate(day))).toBe(day)
      day = addDays(day, 1)
    }
    expect(day).toBe('2027-01-01')
  })
  it('starts weeks on Monday', () => {
    expect(weekStart('2026-12-21')).toBe('2026-12-21')
    expect(weekStart('2026-12-27')).toBe('2026-12-21')
    expect(weekStart('2026-12-28')).toBe('2026-12-28')
  })
  it('validates days', () => {
    expect(isDay('2026-02-28')).toBe(true)
    expect(isDay('2026-02-30')).toBe(false)
    expect(isDay('2026-2-3')).toBe(false)
    expect(isDay(null)).toBe(false)
  })
  it('formats relative days', () => {
    expect(formatDay('2026-12-22', '2026-12-22')).toBe('Hoje')
    expect(formatDay('2026-12-23', '2026-12-22')).toBe('Amanhã')
    expect(formatDay('2026-12-21', '2026-12-22')).toBe('Ontem')
  })
})
