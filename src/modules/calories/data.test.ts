import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { listEvents } from '@/shared/gamification'
import { addMeal, deleteMeal, getGoal, listMeals, parseKcal, recentMeals, repeatMeal, setGoal, totalKcal, updateMeal } from './data'

const DAY = '2026-12-21'
const at = (hour: number, minute = 0) => vi.setSystemTime(new Date(2026, 11, 21, hour, minute))
const meal = (name: string, kcal: number, time = '12:00') => ({ name, kcal, time })

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 21, 8) })
})
afterEach(() => vi.useRealTimers())

it('lists only the day, ordered by time, and sums it', async () => {
  await addMeal(DAY, meal('Jantar', 700, '20:00'))
  await addMeal(DAY, meal('Café', 250.4, '07:30'))
  await addMeal('2026-12-20', meal('Ontem', 999))
  const meals = await listMeals(DAY)
  expect(meals.map((m) => m.name)).toEqual(['Café', 'Jantar'])
  expect(totalKcal(meals)).toBe(950)
  expect(totalKcal([])).toBe(0)
})

it('fills an empty name and time', async () => {
  await addMeal(DAY, { name: '  ', kcal: 0, time: '' })
  expect((await listMeals(DAY))[0]).toMatchObject({ name: 'Refeição', kcal: 0, time: '08:00' })
})

it('lists recent meals once per name and kcal, latest first', async () => {
  for (const [i, m] of [meal('Pão', 200), meal('Maçã', 80), meal('Pão', 300), meal('pao ', 200)].entries()) {
    at(9, i)
    await addMeal(DAY, m)
  }
  expect((await recentMeals(6)).map((m) => [m.name, m.kcal])).toEqual([['pao', 200], ['Pão', 300], ['Maçã', 80]])
  expect(await recentMeals(2)).toHaveLength(2)
})

it('repeats a meal on the given day at the current time', async () => {
  await addMeal(DAY, meal('Almoço', 600))
  at(15, 5)
  await repeatMeal((await listMeals(DAY))[0]!, '2026-12-20')
  expect(await listMeals('2026-12-20')).toMatchObject([{ name: 'Almoço', kcal: 600, time: '15:05' }])
  expect(await listMeals(DAY)).toHaveLength(1)
  expect(await listEvents()).toHaveLength(2)
})

it('updates without scoring again', async () => {
  const id = await addMeal(DAY, meal('Almoço', 600))
  await updateMeal(id, meal(' Almoço grande ', 800, '13:00'))
  expect(await listMeals(DAY)).toMatchObject([{ id, name: 'Almoço grande', kcal: 800, time: '13:00' }])
  expect(await listEvents()).toHaveLength(1)
})

it('removes meal and XP on delete, and undo restores both', async () => {
  const id = await addMeal(DAY, meal('Almoço', 600))
  const before = [await listMeals(DAY), await listEvents()]
  expect(before[1]).toHaveLength(1)
  const undo = await deleteMeal(id)
  expect([await listMeals(DAY), await listEvents()]).toEqual([[], []])
  await undo()
  expect([await listMeals(DAY), await listEvents()]).toEqual(before)
})

it('sets and removes the goal', async () => {
  expect(await getGoal()).toBeNull()
  await setGoal(2000)
  expect(await getGoal()).toBe(2000)
  await setGoal(null)
  expect(await getGoal()).toBeNull()
  await expect(setGoal(0)).rejects.toThrow(RangeError)
})

it.each([NaN, Infinity, -1, 20_001])('rejects %s kcal and saves nothing', async (kcal) => {
  await expect(addMeal(DAY, meal('X', kcal))).rejects.toThrow(RangeError)
  expect(await listMeals(DAY)).toEqual([])
  expect(await listEvents()).toEqual([])
})

it.each([
  ['350', 350], [' 350,6 ', 351], ['1.850', 1850], ['0', 0], ['20000', 20_000],
  ['20001', null], ['', null], ['-5', null], ['abc', null],
])('reads "%s" as %s', (text, expected) => {
  expect(parseKcal(text)).toBe(expected)
})
