import { expect, it } from 'vitest'
import { clampRest, formatClock, restStatus, shiftRest } from './rest'

it('counts down from the end instant', () => {
  expect(restStatus(null, 0)).toMatchObject({ phase: 'idle', nextMs: null })
  expect(restStatus(90_000, 0)).toEqual({ phase: 'running', seconds: 90, nextMs: 1000 })
  expect(restStatus(90_000, 500)).toEqual({ phase: 'running', seconds: 90, nextMs: 500 })
  expect(restStatus(90_000, 89_999)).toMatchObject({ phase: 'running', seconds: 1 })
  expect(restStatus(90_000, 90_000)).toMatchObject({ phase: 'done', nextMs: 60_000 })
  expect(restStatus(90_000, 150_000).phase).toBe('idle')
  expect(restStatus(700_000, 0).phase).toBe('idle')
})

it('shifts the end without passing the limits', () => {
  expect(shiftRest(30_000, 0, 15)).toBe(45_000)
  expect(shiftRest(10_000, 0, -15)).toBe(0)
  expect(shiftRest(595_000, 0, 15)).toBe(600_000)
})

it('keeps the duration in steps of 15 s and shows it as a clock', () => {
  expect([clampRest(0), clampRest(92), clampRest(9999)]).toEqual([15, 90, 600])
  expect([formatClock(5), formatClock(90), formatClock(600)]).toEqual(['0:05', '1:30', '10:00'])
})
