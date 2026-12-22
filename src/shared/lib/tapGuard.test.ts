import { expect, it } from 'vitest'
import { isTapOnNextRow } from './tapGuard'

it('guards the row that slides under a double tap, also from the list below', () => {
  document.body.innerHTML = '<ul id="a"></ul><ul id="b"></ul>'
  const [a, b] = [document.getElementById('a')!, document.getElementById('b')!]
  expect(isTapOnNextRow('1', a, 1000)).toBe(false)
  // The same row again: checked and unchecked.
  expect(isTapOnNextRow('1', a, 1100)).toBe(false)
  expect(isTapOnNextRow('2', a, 1200)).toBe(true)
  expect(isTapOnNextRow('2', a, 2000)).toBe(false)
  // Another list still on screen is another place to tap.
  expect(isTapOnNextRow('3', b, 2100)).toBe(false)
  b.remove()
  expect(isTapOnNextRow('4', a, 2200)).toBe(true)
})
