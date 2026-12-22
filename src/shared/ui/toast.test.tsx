import { act, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { showToast, ToastHost } from './toast'

beforeEach(() => {
  vi.useFakeTimers()
})
afterEach(() => {
  act(() => vi.advanceTimersByTime(20_000))
  vi.useRealTimers()
})
const wait = (ms: number) => act(() => vi.advanceTimersByTime(ms))

it('keeps an undo when another message comes', () => {
  const undo = vi.fn()
  render(<ToastHost />)
  act(() => showToast('Nota excluída', { undo }))
  act(() => showToast('Nota salva'))
  wait(4000)
  expect(screen.queryByText('Nota salva')).not.toBeInTheDocument()
  act(() => screen.getByRole('button', { name: /Desfazer/ }).click())
  expect(undo).toHaveBeenCalledOnce()
  expect(screen.queryByText('Nota excluída')).not.toBeInTheDocument()
})

it('shows at most two, and only the last without an undo', () => {
  render(<ToastHost />)
  for (const name of ['A', 'B', 'C']) act(() => showToast(name, { undo: () => {} }))
  expect(screen.getAllByRole('button')).toHaveLength(2)
  act(() => showToast('D'))
  act(() => showToast('E'))
  expect(screen.getByRole('status')).toHaveTextContent('CDesfazerE')
})

it('waits for an open panel before an undo goes away', () => {
  render(<><ToastHost /><dialog open /></>)
  act(() => showToast('Nota excluída', { undo: () => {} }))
  wait(12_000)
  expect(screen.getByText('Nota excluída')).toBeInTheDocument()
  document.querySelector('dialog')!.removeAttribute('open')
  wait(3000)
  expect(screen.queryByText('Nota excluída')).not.toBeInTheDocument()
})
