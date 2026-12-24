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
  // Only now it can be reached.
  wait(7000)
  expect(screen.getByText('Nota excluída')).toBeInTheDocument()
  wait(2000)
  expect(screen.queryByText('Nota excluída')).not.toBeInTheDocument()
})

it('takes only the last message to another screen, with any shown together', () => {
  const leave = () => act(() => void window.dispatchEvent(new HashChangeEvent('hashchange')))
  render(<ToastHost />)
  act(() => showToast('A', { undo: () => {} }))
  wait(3000)
  act(() => showToast('B', { undo: () => {} }))
  leave()
  expect(screen.queryByText('A')).not.toBeInTheDocument()
  act(() => showToast('C'))
  leave()
  expect(screen.getByText('B')).toBeInTheDocument()
  expect(screen.getByText('C')).toBeInTheDocument()
})

it('does not lose the undo when a plain message comes before the change of screen', () => {
  render(<ToastHost />)
  act(() => showToast('Item excluído', { undo: () => {} }))
  wait(2000)
  act(() => showToast('Pão já está na lista'))
  act(() => void window.dispatchEvent(new HashChangeEvent('hashchange')))
  expect(screen.getByText('Item excluído')).toBeInTheDocument()
})

it('keeps an important message until the open panel closes', () => {
  render(<ToastHost />)
  const dialog = document.body.appendChild(document.createElement('dialog'))
  dialog.open = true
  act(() => showToast('Descanso concluído', { waits: true }))
  wait(10_000)
  expect(screen.getByText('Descanso concluído')).toBeInTheDocument()
  dialog.remove()
  wait(3000)
  expect(screen.getByText('Descanso concluído')).toBeInTheDocument()
  wait(1500)
  expect(screen.queryByText('Descanso concluído')).not.toBeInTheDocument()
})

it('shows one message of a group at a time, and leaves the others', () => {
  render(<ToastHost />)
  act(() => showToast('500 ml', { undo: () => {}, group: 'water' }))
  act(() => showToast('300 ml', { undo: () => {}, group: 'water' }))
  expect(screen.queryByText('500 ml')).not.toBeInTheDocument()
  act(() => showToast('Nota excluída', { undo: () => {} }))
  expect(screen.getByText('300 ml')).toBeInTheDocument()
})

it('does not lose a waiting message when saving closes the panel', () => {
  render(<ToastHost />)
  act(() => showToast('Descanso concluído', { waits: true }))
  act(() => showToast('Registrado: Arroz', { undo: () => {} }))
  expect(screen.getByText('Descanso concluído')).toBeInTheDocument()
  expect(screen.getByText('Registrado: Arroz')).toBeInTheDocument()
})

it('gives an undo its whole time also when the panel closes just before it would end', () => {
  render(<ToastHost />)
  const dialog = document.body.appendChild(document.createElement('dialog'))
  dialog.open = true
  act(() => showToast('Registrado: Arroz', { undo: () => {} }))
  wait(7000)
  dialog.remove()
  wait(7000)
  expect(screen.getByText('Registrado: Arroz')).toBeInTheDocument()
  wait(1500)
  expect(screen.queryByText('Registrado: Arroz')).not.toBeInTheDocument()
})
