import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it, vi } from 'vitest'
import { listMeals } from './data'
import { FOODS } from './foods'
import { MealSheet } from './MealSheet'
import { measuredFoods, measuresOf } from './measures'

const DAY = '2026-12-22'

it('only has measures of listed foods, with likely weights', () => {
  const names = new Set(FOODS.map((f) => f.name))
  expect(measuredFoods().filter((name) => !names.has(name))).toEqual([])
  for (const name of measuredFoods()) {
    const measures = measuresOf(name)
    expect(measures.length, name).toBeLessThanOrEqual(3)
    expect(new Set(measures.map((m) => m.label)).size, name).toBe(measures.length)
    for (const { grams } of measures) expect(grams > 0 && grams <= 600, name).toBe(true)
  }
  expect(measuresOf('PAO FRANCES')).not.toEqual([])
  expect(measuresOf('Comida da vó')).toEqual([])
})

it('offers foods of the list to a meal typed by its total, and goes on by weight', async () => {
  const user = userEvent.setup()
  render(<MealSheet day={DAY} onClose={() => {}} />)
  await user.type(screen.getByLabelText(/^Nome/), 'baguete')
  await user.click(await screen.findByRole('button', { name: /^Baguete de fermentação natural/ }))
  expect(screen.getByRole('radio', { name: 'Por peso' })).toBeChecked()
  expect(screen.getByLabelText('kcal em 100 g')).toHaveValue('272')
  await user.type(screen.getByLabelText('Peso (g)'), '100')
  await user.click(screen.getByRole('button', { name: 'Salvar' }))
  expect(await listMeals(DAY)).toMatchObject([{ kcal: 272, weight: { grams: 100, macrosPer100g: { carbs: 51.9 } } }])
})

it('says what to do with a food that is not listed, and offers it the next time', async () => {
  const user = userEvent.setup()
  const { unmount } = render(<MealSheet day={DAY} onClose={() => {}} />)
  await user.click(screen.getByRole('radio', { name: 'Por peso' }))
  await user.type(screen.getByLabelText(/^Nome/), 'Tareco')
  expect(await screen.findByText(/^Não está na lista/)).toBeVisible()
  await user.type(screen.getByLabelText('kcal em 100 g'), '400')
  expect(screen.queryByText(/^Não está na lista/)).toBeNull()
  await user.type(screen.getByLabelText('Peso (g)'), '50')
  await user.click(screen.getByRole('button', { name: 'Salvar' }))
  await vi.waitFor(async () => expect(await listMeals(DAY)).toHaveLength(1))
  unmount()
  render(<MealSheet day={DAY} onClose={() => {}} />)
  await user.type(screen.getByLabelText(/^Nome/), 'tarec')
  expect(await screen.findByRole('button', { name: /^Tareco/ })).toBeVisible()
})

it('adds one unit at each tap', async () => {
  const user = userEvent.setup()
  render(<MealSheet day={DAY} onClose={() => {}} />)
  await user.click(screen.getByRole('radio', { name: 'Por peso' }))
  await user.type(screen.getByLabelText(/^Nome/), 'pão francês')
  await user.click(await screen.findByRole('button', { name: /^Pão francês/ }))
  const unit = screen.getByRole('button', { name: /^\+ 1 unidade/ })
  await user.click(unit)
  await user.click(unit)
  expect(screen.getByLabelText('Peso (g)')).toHaveValue('100')
  await user.click(screen.getByRole('button', { name: 'Salvar' }))
  expect(await listMeals(DAY)).toMatchObject([{ name: 'Pão francês', kcal: 300, weight: { grams: 100 } }])
})
