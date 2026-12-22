import { act, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { playChime } from '@/shared/lib/sound'
import { ToastHost } from '@/shared/ui'
import { stopRestAway, watchRestAway } from './restAway'

vi.mock('@/shared/lib/sound', () => ({ playChime: vi.fn(), prepareSound: vi.fn() }))

beforeEach(() => {
  vi.useFakeTimers()
  vi.mocked(playChime).mockClear()
})
afterEach(() => {
  stopRestAway()
  vi.useRealTimers()
})

it('warns about the end of the rest on another screen, with sound only when asked', () => {
  render(<ToastHost />)
  watchRestAway(Date.now() + 15_000, true)
  act(() => vi.advanceTimersByTime(14_000))
  expect(screen.queryByText('Descanso concluído')).not.toBeInTheDocument()
  act(() => vi.advanceTimersByTime(1000))
  expect(screen.getByText('Descanso concluído')).toBeInTheDocument()
  expect(playChime).toHaveBeenCalledOnce()
  watchRestAway(Date.now() + 1000, false)
  act(() => vi.advanceTimersByTime(1000))
  expect(playChime).toHaveBeenCalledOnce()
})

it('stays quiet when stopped, already over or found out too late', () => {
  render(<ToastHost />)
  watchRestAway(Date.now() + 1000, true)
  stopRestAway()
  watchRestAway(Date.now() - 1, true)
  act(() => vi.advanceTimersByTime(5000))
  watchRestAway(Date.now() + 1000, true)
  vi.setSystemTime(Date.now() + 60_000)
  act(() => vi.advanceTimersByTime(1000))
  expect(playChime).not.toHaveBeenCalled()
  expect(screen.queryByText('Descanso concluído')).not.toBeInTheDocument()
})
