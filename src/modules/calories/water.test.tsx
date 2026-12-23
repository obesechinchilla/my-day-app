import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it } from 'vitest'
import { listEvents } from '@/shared/gamification'
import { addDays, today } from '@/shared/lib/dates'
import { ToastHost } from '@/shared/ui'
import { TodaySummary } from './TodaySummary'
import { addWater, deleteWater, formatWater, getWaterGoal, lastWaterMl, listWater, parseMl, parseWaterGoal, setWaterGoal, totalWater } from './water'
import { WaterSection } from './WaterSection'

/** The text of a whole line, even when part of it is only for screen readers. */
const line = (text: string) => (_: string, element: Element | null) => element?.tagName === 'P' && element.textContent === text

const DAY = today()
const YESTERDAY = addDays(DAY, -1)
const user = userEvent.setup()
const button = (name: string) => screen.findByRole('button', { name })

it('sums only the day and remembers the last amount', async () => {
  expect(await lastWaterMl()).toBe(200)
  await addWater(DAY, 300)
  await addWater(DAY, 950)
  await addWater(YESTERDAY, 500)
  expect(totalWater(await listWater(DAY))).toBe(1250)
  expect(totalWater(await listWater(YESTERDAY))).toBe(500)
})

it('removes the entry and its XP, and undo restores both', async () => {
  const id = await addWater(DAY, 300)
  const before = [await listWater(DAY), await listEvents()]
  expect(before[1]).toMatchObject([{ action: 'calories.water', recordId: id }])
  const undo = await deleteWater(id)
  expect([await listWater(DAY), await listEvents()]).toEqual([[], []])
  expect(await deleteWater(id)).toBeNull()
  await undo!()
  expect([await listWater(DAY), await listEvents()]).toEqual(before)
})

it.each([NaN, 0, -1, 0.5, 5001])('rejects %s ml and saves nothing', async (ml) => {
  await expect(addWater(DAY, ml)).rejects.toThrow(RangeError)
  expect(await listWater(DAY)).toEqual([])
  expect(await listEvents()).toEqual([])
})

it.each([
  ['350', 350], [' 1.500 ', 1500], ['5000', 5000], ['250,4', 250],
  ['0', null], ['0,2', null], ['5001', null], ['', null], ['-5', null], ['abc', null],
])('reads "%s" as %s', (text, expected) => expect(parseMl(text)).toBe(expected))

it('formats ml and litres', () => {
  expect([0, 750, 1000, 1250].map(formatWater)).toEqual(['0 ml', '750 ml', '1 L', '1,25 L'])
})

it('registers with one tap, with another amount, and deletes with undo', async () => {
  render(<><WaterSection day={DAY} /><ToastHost /></>)
  const region = within(screen.getByRole('region', { name: 'Água' }))
  await user.click(await button('Registrar 300 ml de água'))
  await waitFor(() => expect(region.getByText('Ver 1 registro')).toBeVisible())

  await user.click(await button('Outra quantidade'))
  expect(screen.getByLabelText('Quantidade (ml)')).toHaveFocus()
  await user.keyboard('0{Enter}')
  expect(screen.getByRole('alert')).toBeVisible()
  await user.clear(screen.getByLabelText('Quantidade (ml)'))
  await user.keyboard('750{Enter}')
  expect(await region.findByText('1,05 L')).toBeVisible()
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

  await user.click(await button('Desfazer'))
  await waitFor(async () => expect(await listWater(DAY)).toMatchObject([{ ml: 300 }]))
})

it('says the day when it is not today', async () => {
  render(<><WaterSection day={YESTERDAY} /><ToastHost /></>)
  await user.click(await button('Registrar 200 ml de água'))
  expect(await screen.findByText('Água registrada ontem: 200 ml')).toBeVisible()
})

it('repeats the last amount from the Today card', async () => {
  await addWater(DAY, 500)
  render(<TodaySummary />)
  await user.click(await button('Registrar 500 ml de água'))
  expect(await screen.findByText(line('Água 1 L'))).toBeVisible()
})

it('sets, shows, changes and removes the goal', async () => {
  await addWater(DAY, 500)
  render(<><WaterSection day={DAY} /><TodaySummary /></>)
  await user.click(await button('Definir meta de água'))
  await user.keyboard('10.001{Enter}')
  expect(screen.getByRole('alert')).toBeVisible()
  await user.clear(screen.getByLabelText('Meta (ml)'))
  await user.keyboard('2.500{Enter}')
  expect(await screen.findByText(line('Água 500 ml de 2,5 L'))).toBeVisible()
  expect(screen.getAllByRole('progressbar', { name: 'Água do dia' })).toHaveLength(2)

  await user.click(await button('Editar meta de água'))
  await user.click(await button('Remover meta'))
  expect(await button('Definir meta de água')).toBeVisible()
  expect(await getWaterGoal()).toBeNull()
  await expect(setWaterGoal(0)).rejects.toThrow(RangeError)
})

it('takes "2" for the goal as litres typed by mistake', () => {
  expect(parseWaterGoal('2')).toBeNull()
  expect(parseWaterGoal('2.000')).toBe(2000)
})

it('fills the bottle up to the goal, and never past it', async () => {
  await setWaterGoal(1000)
  await addWater(DAY, 500)
  render(<TodaySummary />)
  const bottle = await screen.findByRole('progressbar', { name: 'Água do dia' })
  expect(bottle).toHaveAttribute('aria-valuenow', '500')
  // Nothing is poured for what was there before.
  expect(bottle.querySelector('circle')).toBeNull()
  await user.click(await button('Registrar 500 ml de água'))
  await waitFor(() => expect(bottle).toHaveAttribute('aria-valuenow', '1000'))
  expect(bottle.querySelector('circle')).not.toBeNull()
  await user.click(await button('Registrar 500 ml de água'))
  await waitFor(() => expect(bottle).toHaveAttribute('aria-valuetext', '1,5 L de 1 L'))
  expect(bottle).toHaveAttribute('aria-valuenow', '1000')
})
