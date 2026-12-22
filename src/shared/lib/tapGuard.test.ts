import { expect, it } from 'vitest'
import { isRepeatTap } from './tapGuard'

it('ignores a second tap on the same action only for a moment', () => {
  expect(isRepeatTap('eat', 1000)).toBe(false)
  expect(isRepeatTap('eat', 1200)).toBe(true)
  expect(isRepeatTap('shop', 1200)).toBe(false)
  expect(isRepeatTap('eat', 1700)).toBe(false)
  // The clock of the phone went back.
  expect(isRepeatTap('eat', 500)).toBe(false)
})
