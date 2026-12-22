import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { db } from '@/shared/db'
import { ToastHost } from '@/shared/ui'
import { MealSheet } from './MealSheet'
import { Screen } from './Screen'
import { addShoppingItem, listShopping } from './shopping'
import { listWater } from './water'

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 21, 23, 58) })
})
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

it('forgets the time of a meal draft left on another day, and keeps the rest', async () => {
  const first = render(<MealSheet day="2026-12-21" onClose={() => {}} />)
  await userEvent.type(screen.getByLabelText(/^Nome/), 'Pão')
  fireEvent.change(screen.getByLabelText('Horário'), { target: { value: '13:00' } })
  first.unmount()
  const again = render(<MealSheet day="2026-12-21" onClose={() => {}} />)
  expect(screen.getByLabelText('Horário')).toHaveValue('13:00')
  again.unmount()
  vi.setSystemTime(new Date(2026, 11, 23, 8))
  render(<MealSheet day="2026-12-23" onClose={() => {}} />)
  expect(screen.getByLabelText('Horário')).toHaveValue('08:00')
  expect(screen.getByLabelText(/^Nome/)).toHaveValue('Pão')
})

it('keeps the water panel, and its day, when midnight passes', async () => {
  render(<Screen path={[]} />)
  await userEvent.click(await screen.findByRole('button', { name: 'Outra quantidade' }))
  await userEvent.type(screen.getByLabelText('Quantidade (ml)'), '750')
  vi.setSystemTime(new Date(2026, 11, 22, 0, 1))
  act(() => void document.dispatchEvent(new Event('visibilitychange')))
  expect(await screen.findByText(/22 de dezembro/)).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Salvar' }))
  await waitFor(async () => expect(await listWater('2026-12-21')).toMatchObject([{ ml: 750 }]))
})

it('gives back a shopping item that could not be saved', async () => {
  render(<><Screen path={['compras']} /><ToastHost /></>)
  const field = await screen.findByLabelText('Novo item')
  vi.spyOn(db.shoppingItems, 'bulkPut').mockRejectedValue(new DOMException('', 'QuotaExceededError'))
  await userEvent.type(field, 'arroz{Enter}')
  expect(await screen.findByText(/Não foi possível adicionar/)).toBeInTheDocument()
  expect(field).toHaveValue('arroz')
})

it('checks one shopping item when the next one slides under a double tap', async () => {
  await addShoppingItem('Leite')
  await addShoppingItem('Pão')
  render(<Screen path={['compras']} />)
  const [first, second] = await screen.findAllByRole('checkbox')
  fireEvent.click(first!)
  fireEvent.click(second!)
  await waitFor(async () => expect((await listShopping()).filter((i) => i.checkedAt)).toMatchObject([{ name: 'Leite' }]))
})
