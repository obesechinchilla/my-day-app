import { act, fireEvent, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { SCREEN_ON_MS, useScreenOn } from './useScreenOn'

/** Locks not released, as the phone sees them. */
let held = 0
const request = vi.fn()
const settle = () => act(async () => {})

function newLock() {
  held++
  const lock = {
    released: false,
    release: async () => {
      if (!lock.released) held--
      lock.released = true
    },
  }
  return lock
}

beforeEach(() => {
  held = 0
  request.mockReset().mockImplementation(async () => newLock())
  vi.stubGlobal('navigator', Object.assign(Object.create(navigator), { wakeLock: { request } }))
  vi.useFakeTimers()
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

it('keeps the screen on only while active', async () => {
  const { rerender, unmount } = renderHook(({ on }) => useScreenOn(on), { initialProps: { on: false } })
  await settle()
  expect(request).not.toHaveBeenCalled()
  rerender({ on: true })
  await settle()
  expect(held).toBe(1)
  fireEvent.click(document.body)
  await settle()
  expect(request).toHaveBeenCalledTimes(1)
  rerender({ on: false })
  await settle()
  expect(held).toBe(0)
  rerender({ on: true })
  await settle()
  unmount()
  await settle()
  expect(held).toBe(0)
})

it('lets the screen go off without a touch for long, and a touch keeps it on again', async () => {
  renderHook(() => useScreenOn(true))
  await settle()
  vi.advanceTimersByTime(SCREEN_ON_MS - 1)
  fireEvent.click(document.body)
  vi.advanceTimersByTime(SCREEN_ON_MS - 1)
  await settle()
  expect(held).toBe(1)
  vi.advanceTimersByTime(1)
  await settle()
  expect(held).toBe(0)
  fireEvent.touchEnd(document.body)
  await settle()
  expect(held).toBe(1)
})

it('asks again after coming back to the app, and after being refused', async () => {
  const lock = newLock()
  request.mockRejectedValueOnce(new DOMException('', 'NotAllowedError')).mockResolvedValueOnce(lock)
  renderHook(() => useScreenOn(true))
  await settle()
  fireEvent.click(document.body)
  await settle()
  expect(request).toHaveBeenCalledTimes(2)
  // The phone lets go of it by itself when the app is hidden.
  await lock.release()
  fireEvent(document, new Event('visibilitychange'))
  await settle()
  expect(held).toBe(1)
})

it('does not keep it when the screen is left before the answer', async () => {
  const { promise, resolve: answer } = Promise.withResolvers<unknown>()
  request.mockReturnValueOnce(promise)
  const { unmount } = renderHook(() => useScreenOn(true))
  unmount()
  answer(newLock())
  await settle()
  expect(held).toBe(0)
})
