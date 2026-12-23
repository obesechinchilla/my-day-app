import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { listEvents } from '@/shared/gamification'
import {
  addMeal,
  deleteMeal,
  getGoal,
  kcalByWeight,
  macrosByWeight,
  totalMacros,
  listMeals,
  parseGrams,
  parseKcal,
  parseKcalPer100g,
  recentFoods,
  mealsForNow,
  recentMeals,
  setGoal,
  totalKcal,
  updateMeal,
} from './data'
import { findFoods } from './findFoods'
import { EVERYDAY, FOODS } from './foods'
import { onDay } from './feedback'
import { repeatMeal } from './recipes'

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
  // A second tap on delete must not take the place of the undo that works.
  expect(await deleteMeal(id)).toBeNull()
  await undo!()
  expect([await listMeals(DAY), await listEvents()]).toEqual(before)
})

it('offers first the meals usual at this time, then the other recent ones', async () => {
  const eaten = [['Pão', '07:30'], ['Pão', '08:10'], ['Arroz', '08:00'], ['Arroz', '12:00'], ['Arroz', '12:30'], ['Sopa', '20:00'], ['Leite', '23:30']] as const
  for (const [i, [name, time]] of eaten.entries()) {
    at(9, i)
    await addMeal(DAY, meal(name, 100, time))
  }
  const names = async (limit: number, now: string) => (await mealsForNow(limit, now)).map((m) => m.name)
  expect(await names(6, '08:00')).toEqual(['Pão', 'Leite', 'Sopa', 'Arroz'])
  expect(await names(1, '12:15')).toEqual(['Arroz'])
  // Close across midnight.
  expect(await names(1, '00:30')).toEqual(['Leite'])
})

it('offers different meals to repeat before other versions of the same one', async () => {
  for (const [name, kcal] of [['Leite', 120], ['Arroz', 300], ['arroz', 320], ['Arroz', 340]] as const) await addMeal(DAY, meal(name, kcal))
  const found = (await mealsForNow(3, '12:00')).map((m) => [m.name, m.kcal])
  expect(new Set(found.slice(0, 2).map(([name]) => String(name).toLowerCase()))).toEqual(new Set(['arroz', 'leite']))
  expect(found).toHaveLength(3)
  expect(String(found[2]![0]).toLowerCase()).toBe('arroz')
})

it('says the day in a sentence', () => {
  expect([DAY, '2026-12-20', '2026-12-14'].map((day) => onDay(day, DAY))).toEqual(['hoje', 'ontem', expect.stringMatching(/^em seg\., 14 de dez/)])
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

it('calculates by weight, keeps the weight when repeated and drops it when typed directly', async () => {
  expect(kcalByWeight({ grams: 62.5, kcalPer100g: 130 })).toBe(81)
  const weight = { grams: 150, kcalPer100g: 128, macrosPer100g: { carbs: 28.1, protein: 2.5, fat: 0.2 } }
  const id = await addMeal(DAY, { name: 'Arroz', kcal: 0, time: '12:00', weight })
  await repeatMeal((await listMeals(DAY))[0]!, '2026-12-20')
  expect(await listMeals('2026-12-20')).toMatchObject([{ kcal: 192, weight }])
  await updateMeal(id, meal('Arroz', 200))
  expect(await listMeals(DAY)).toMatchObject([{ kcal: 200, weight: null }])
})

it('remembers each food once, with its latest calories', async () => {
  for (const [i, [name, kcalPer100g]] of ([['Arroz', 120], ['Feijão', 76], ['arroz', 128]] as const).entries()) {
    at(9, i)
    await addMeal(DAY, { name, kcal: 0, time: '', weight: { grams: 100, kcalPer100g, macrosPer100g: null } })
  }
  await addMeal(DAY, meal('Pizza', 800))
  expect(await recentFoods(10)).toEqual([
    { name: 'arroz', kcalPer100g: 128, macrosPer100g: null },
    { name: 'Feijão', kcalPer100g: 76, macrosPer100g: null },
  ])
})

it.each([[0, 100], [2001, 100], [NaN, 100], [100, -1], [100, 1001], [100, NaN]])('rejects %s g at %s kcal', async (grams, kcalPer100g) => {
  await expect(addMeal(DAY, { ...meal('X', 1), weight: { grams, kcalPer100g, macrosPer100g: null } })).rejects.toThrow(RangeError)
  expect(await listMeals(DAY)).toEqual([])
})

it('reads weights and calories in 100 g', () => {
  expect(['150', '62,5', '1.500', '0', '2001', ''].map((text) => parseGrams(text))).toEqual([150, 62.5, 1500, null, null, null])
  expect(['128', '0', '35,5', '1001', '-1', ''].map(parseKcalPer100g)).toEqual([128, 0, 35.5, null, null, null])
})

it('sums macros only of the meals that have them', () => {
  const rice = { grams: 150, kcalPer100g: 128, macrosPer100g: { carbs: 28.1, protein: 2.5, fat: 0.2 } }
  expect(macrosByWeight(rice)).toEqual({ carbs: 42.2, protein: 3.8, fat: 0.3 })
  expect(macrosByWeight({ ...rice, macrosPer100g: null })).toBeNull()
  expect(totalMacros([{ weight: rice }, { weight: rice }, { weight: null }])).toEqual({ macros: { carbs: 84.3, protein: 7.5, fat: 0.6 }, missing: 1 })
  expect(totalMacros([{ weight: null }])).toBeNull()
})

it('has a valid food list, close to the energy of its macros', () => {
  expect(new Set(FOODS.map((f) => f.name)).size).toBe(FOODS.length)
  expect([...EVERYDAY].filter((name) => !FOODS.some((f) => f.name === name))).toEqual([])
  for (const { name, kcalPer100g, macrosPer100g: m } of FOODS) {
    expect(m.carbs + m.protein + m.fat, name).toBeLessThanOrEqual(101)
    // Drinks with alcohol get energy from it. USDA counts less energy for the carbohydrates of corn.
    if (/^(Vinho|Destilado)/.test(name) || name === 'Milho verde cozido') continue
    // Beer has alcohol and lime has citric acid, which counts as carbohydrate; TACO publishes these dishes with a lower energy than their macros.
    if (['Cerveja pilsen', 'Limão tahiti', 'Feijão tropeiro', 'Feijoada'].includes(name)) continue
    expect(Math.abs(4 * m.carbs + 4 * m.protein + 9 * m.fat - kcalPer100g), name).toBeLessThanOrEqual(Math.max(15, kcalPer100g * 0.15))
  }
})

it('finds foods by any words, own foods first', () => {
  const names = (text: string, own = [] as Parameters<typeof findFoods>[1]) => findFoods(text, own, 4).map((f) => f.name)
  expect(names('frango peito grelhado')).toEqual(['Peito de frango grelhado'])
  expect(names('feijao carioca')).toEqual(['Feijão-carioca cozido', 'Feijão-carioca cru'])
  expect(findFoods('feijao carioca', [], 1, true)).toMatchObject([{ name: 'Feijão-carioca cru' }])
  expect(names('frango').slice(0, 2)).toEqual(['Peito de frango cozido', 'Peito de frango grelhado'])
  expect(names('mel')[0]).toBe('Mel')
  expect(names('arroz').slice(0, 2)).toEqual(['Arroz branco cozido', 'Arroz integral cozido'])
  const own = [{ name: 'arroz branco cozido', kcalPer100g: 140, macrosPer100g: null }]
  expect(findFoods('arroz', own, 2)).toMatchObject([{ kcalPer100g: 140 }, { name: 'Arroz integral cozido' }])
  expect(names('  ')).toEqual([])
  // Same food and calories, typed by hand: the macros of the list are kept.
  expect(findFoods('arroz', [{ ...own[0]!, kcalPer100g: 128 }], 1)).toMatchObject([{ name: 'Arroz branco cozido', macrosPer100g: { carbs: 28.1 } }])
})

it('puts raw foods first when cooking, even before a cooked one eaten before', () => {
  const eaten = [{ name: 'Arroz branco cozido', kcalPer100g: 128, macrosPer100g: null }]
  expect(findFoods('arroz', eaten, 3, true).map((f) => f.name)).toEqual(['Arroz branco cru', 'Arroz integral cru', 'Arroz branco cozido'])
  expect(findFoods('arroz', eaten, 1)[0]?.name).toBe('Arroz branco cozido')
})

it('finds foods by everyday names', () => {
  const names = (text: string) => findFoods(text, [], 4).map((f) => f.name)
  expect(names('Strogonoff de frango')).toEqual(['Estrogonofe de frango'])
  expect(names('filé de frango grelhado')).toEqual(['Peito de frango grelhado'])
  expect(names('bife grelhado')).toContain('Patinho grelhado')
  expect(names('peixe')).toHaveLength(4)
  expect(names('aipim frito')).toEqual([])
  expect(names('baguete de fermentação natural')).toEqual(['Baguete de fermentação natural'])
  expect(names('pão de fermentação natural')).toEqual(['Pão de fermentação natural'])
  expect(names('pão levain')).toEqual(['Pão de fermentação natural'])
  expect(names('sourdough')).toHaveLength(2)
  expect(names('pao')).toContain('Pão de fermentação natural')
  // In the plural, and with words that only join others.
  expect(names('ovos')[0]).toBe('Ovo cozido')
  expect(names('pães de fermentação natural')).toEqual(['Pão de fermentação natural'])
  expect(names('pão com fermentação natural')).toEqual(['Pão de fermentação natural'])
  for (const text of ['bananas', 'feijões', 'camarões', 'nozes', 'pastéis', 'cereais', 'maçãs', 'queijos']) expect(names(text), text).not.toEqual([])
  // Every listed name of a synonym exists.
  for (const text of ['strogonoff', 'bife', 'macaxeira', 'jerimum', 'mexerica', 'bergamota', 'muçarela', 'pão de sal', 'cacetinho', 'coca-cola', 'espaguete', 'massa madre', 'baguette', 'pão árabe', 'pão pita', 'pão de cachorro-quente', 'blueberry', 'hummus', 'champignon', 'manteiga de amendoim', 'cuscuz de sêmola']) expect(names(text)).not.toEqual([])
})

it('knows raw pasta, and keeps own foods in sight when cooking', () => {
  const own = (name: string) => [{ name, kcalPer100g: 200, macrosPer100g: null }]
  expect(findFoods('macarrao', [], 1, true)[0]?.name).toBe('Macarrão (cru)')
  expect(findFoods('queijo', own('Meu queijo'), 5, true)[0]?.name).toBe('Meu queijo')
  for (const [text, name] of [['frango', 'Frango da feira'], ['batata', 'Purê de batata pronto']] as const) {
    expect(findFoods(text, own(name), 5, true).map((f) => f.name)).toContain(name)
  }
  expect(findFoods('arroz', own('Arroz da casa'), 1, true)[0]?.name).toBe('Arroz da casa')
})
