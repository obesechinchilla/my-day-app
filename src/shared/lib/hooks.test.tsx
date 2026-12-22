import { act, renderHook } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { newId } from './id'
import { matchRoute } from './router'
import { useDraft } from './useDraft'
import { useToday } from './useToday'

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

it('moves to the next day when midnight passes with the app open', () => {
  vi.useFakeTimers({ now: new Date(2026, 11, 31, 23, 59, 50) })
  const { result } = renderHook(useToday)
  expect(result.current).toBe('2026-12-31')
  act(() => vi.advanceTimersByTime(30_000))
  expect(result.current).toBe('2027-01-01')
})
it('updates the day when the app returns to the foreground', () => {
  vi.useFakeTimers({ now: new Date(2026, 11, 22, 9) })
  const { result } = renderHook(useToday)
  vi.setSystemTime(new Date(2026, 11, 23, 7))
  act(() => void document.dispatchEvent(new Event('visibilitychange')))
  expect(result.current).toBe('2026-12-23')
})
it('keeps a draft after closing, and forgets it when cleared', () => {
  const open = () => renderHook(() => useDraft('t', ''))
  const first = open()
  act(() => first.result.current[1]('oi'))
  first.unmount()
  const second = open()
  expect(second.result.current[0]).toBe('oi')
  act(() => second.result.current[2](''))
  second.unmount()
  expect(open().result.current[0]).toBe('')
})
it('starts clean when a stored draft is damaged', () => {
  localStorage.setItem('draft:t', '{oops')
  expect(renderHook(() => useDraft('t', 'ok')).result.current[0]).toBe('ok')
})
it('creates valid ids without crypto.randomUUID (plain http)', () => {
  vi.stubGlobal('crypto', { getRandomValues: crypto.getRandomValues.bind(crypto) })
  expect(newId()).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/)
})
it('matches only whole route segments', () => {
  expect(matchRoute('/notas/a%20b', '/notas')).toEqual(['a b'])
  expect(matchRoute('/notas', '/notas')).toEqual([])
  expect(matchRoute('/notasx', '/notas')).toBeNull()
})

it('an undo from a closed screen reaches the one opened after it, with its later edits', () => {
  const open = () => renderHook(() => useDraft('t', ['a', 'b']))
  const first = open()
  act(() => first.result.current[1](['a']))
  const undo = () => first.result.current[1]((now) => [...now, 'b'])
  first.unmount()
  const second = open()
  act(() => second.result.current[1](['a', 'c']))
  act(undo)
  expect(second.result.current[0]).toEqual(['a', 'c', 'b'])
})

it('undoes from the latest text when the storage is full', () => {
  const { result } = renderHook(() => useDraft('t', ''))
  act(() => result.current[1]('antes'))
  const full = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw new Error('full')
  })
  act(() => result.current[1]('antes e depois'))
  act(() => result.current[1]((now) => now + '!'))
  expect(result.current[0]).toBe('antes e depois!')
  full.mockRestore()
  act(() => result.current[2](''))
})
