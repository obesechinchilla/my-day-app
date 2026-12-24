import { db, getSetting, setSetting, type FoodWeight, type Macros, type Meal } from '@/shared/db'
import { recordAction, removeRecordEvents, restoreEvents } from '@/shared/gamification'
import { nowIso, nowTime, type Day } from '@/shared/lib/dates'
import { newId } from '@/shared/lib/id'
import { normalize, parseDecimal } from '@/shared/lib/text'
import { LOG_MEAL } from './actions'

export const MAX_KCAL = 20_000
export const MAX_GRAMS = 2000
/** Pure fat has about 900. */
export const MAX_KCAL_PER_100G = 1000
const GOAL_KEY = 'calories.goal'
/** Rows read to find recent meals, so the cost stays the same as the history grows. */
const RECENT_ROWS = 200
/** Only some meals have a weight, so foods look further back. */
const FOOD_ROWS = 1000

export interface MealInput {
  name: string
  /** Ignored when there is a `weight`. */
  kcal: number
  /** `HH:MM`; empty means now. */
  time: string
  weight?: FoodWeight | null
  /** Prepared batch this portion came from. Only used for a new meal. */
  batchId?: string | null
}

/** Accepts "150", "62,5" and "1.500" (thousands). Returns null when it is not above zero and up to `max`. */
export function parseGrams(text: string, max = MAX_GRAMS): number | null {
  const clean = text.trim()
  const value = parseDecimal(/^\d{1,2}\.\d{3}$/.test(clean) ? clean.replace('.', '') : clean)
  return value === null || value <= 0 || value > max ? null : value
}

/** Zero is valid, e.g. for a diet drink. */
export function parseKcalPer100g(text: string): number | null {
  const value = parseDecimal(text)
  return value === null || value > MAX_KCAL_PER_100G ? null : value
}

export const kcalByWeight = ({ grams, kcalPer100g }: Pick<FoodWeight, 'grams' | 'kcalPer100g'>): number => Math.round((grams * kcalPer100g) / 100)

const sumMacros = (items: Macros[]): Macros => {
  const total = (key: keyof Macros) => Math.round(items.reduce((sum, item) => sum + item[key], 0) * 10) / 10
  return { carbs: total('carbs'), protein: total('protein'), fat: total('fat') }
}

const NO_MACROS: Macros = { carbs: 0, protein: 0, fat: 0 }

/** What has no calories, like water and salt, has no macros either, even when they were not given. */
const exactMacros = ({ grams, kcalPer100g, macrosPer100g }: FoodWeight): Macros | null => {
  const m = macrosPer100g ?? (kcalPer100g === 0 ? NO_MACROS : null)
  return m && { carbs: (m.carbs * grams) / 100, protein: (m.protein * grams) / 100, fat: (m.fat * grams) / 100 }
}

/** Not rounded. Macros are null when any food has none, so a partial sum never looks complete. */
export function sumFoods(foods: FoodWeight[]): { grams: number; kcal: number; macros: Macros | null } {
  const macros = foods.map(exactMacros)
  const total = (key: keyof Macros) => macros.reduce((sum, m) => sum + (m?.[key] ?? 0), 0)
  return {
    grams: foods.reduce((sum, f) => sum + f.grams, 0),
    kcal: foods.reduce((sum, f) => sum + (f.grams * f.kcalPer100g) / 100, 0),
    macros: macros.includes(null) ? null : { carbs: total('carbs'), protein: total('protein'), fat: total('fat') },
  }
}

/** Rounded to 0.1 g. */
export function macrosByWeight(weight: FoodWeight): Macros | null {
  const macros = exactMacros(weight)
  return macros && sumMacros([macros])
}

/** Sum of the meals that have macros; `missing` counts the others. Null when none has. */
export function totalMacros(meals: Pick<Meal, 'weight'>[]): { macros: Macros; missing: number } | null {
  const known = meals.flatMap((meal) => (meal.weight && exactMacros(meal.weight)) ?? [])
  return known.length ? { macros: sumMacros(known), missing: meals.length - known.length } : null
}

function checkWeight(weight: FoodWeight): FoodWeight {
  const { grams, kcalPer100g, macrosPer100g } = weight
  if (!(grams > 0 && grams <= MAX_GRAMS && kcalPer100g >= 0 && kcalPer100g <= MAX_KCAL_PER_100G)) throw new RangeError('Invalid food weight')
  if (macrosPer100g && !Object.values(macrosPer100g).every((g) => g >= 0 && g <= 100)) throw new RangeError('Invalid macros')
  return { grams, kcalPer100g, macrosPer100g }
}

/** Accepts "350", "350,5" and "1.850" (thousands). Returns null when it is not a whole amount from 0 to MAX_KCAL. */
export function parseKcal(text: string): number | null {
  const clean = text.trim()
  const value = parseDecimal(/^\d{1,3}(\.\d{3})+$/.test(clean) ? clean.replaceAll('.', '') : clean)
  return value === null || value > MAX_KCAL ? null : Math.round(value)
}

function checkKcal(kcal: number): number {
  if (!Number.isFinite(kcal) || kcal < 0 || kcal > MAX_KCAL) throw new RangeError(`Invalid kcal: ${kcal}`)
  return Math.round(kcal)
}

const clean = ({ name, kcal, time, weight }: MealInput) => ({
  name: name.trim() || 'Refeição',
  kcal: weight ? kcalByWeight(checkWeight(weight)) : checkKcal(kcal),
  weight: weight ? checkWeight(weight) : null,
  time: time || nowTime(),
})

export const totalKcal = (meals: Pick<Meal, 'kcal'>[]): number => meals.reduce((sum, meal) => sum + meal.kcal, 0)

export async function listMeals(day: Day): Promise<Meal[]> {
  const meals = await db.meals.where('day').equals(day).toArray()
  return meals.sort((a, b) => a.time.localeCompare(b.time) || a.createdAt.localeCompare(b.createdAt))
}

/** Meals with the same key count as the same one. */
export const mealKey = (meal: Pick<Meal, 'name' | 'kcal'>): string => `${normalize(meal.name)}|${meal.kcal}`

/** Each meal with every time it was eaten, most recently registered first. */
async function distinctMeals(): Promise<{ meal: Meal; times: string[] }[]> {
  const rows = await db.meals.orderBy('createdAt').reverse().limit(RECENT_ROWS).toArray()
  const distinct = new Map<string, { meal: Meal; times: string[] }>()
  for (const meal of rows) {
    const known = distinct.get(mealKey(meal))
    if (known) known.times.push(meal.time)
    else distinct.set(mealKey(meal), { meal, times: [meal.time] })
  }
  return [...distinct.values()]
}

/** Latest distinct meals, most recently registered first. */
export const recentMeals = async (limit: number): Promise<Meal[]> => (await distinctMeals()).slice(0, limit).map(({ meal }) => meal)

const NEAR_MINUTES = 120

/** Whether two `HH:MM` are close, also across midnight. */
function isNear(a: string, b: string): boolean {
  const minutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3))
  const apart = Math.abs(minutes(a) - minutes(b))
  return Math.min(apart, 24 * 60 - apart) <= NEAR_MINUTES
}

/** Meals to repeat: first the ones eaten around this time at least half of the times, then the other recent ones.
 * Other versions of the same meal, with other calories, only fill the places left. */
export async function mealsForNow(limit: number, now: string = nowTime()): Promise<Meal[]> {
  const all = (await distinctMeals()).map(({ meal, times }) => ({ meal, usual: times.filter((t) => isNear(t, now)).length * 2 >= times.length }))
  const ordered = [...all.filter((m) => m.usual), ...all.filter((m) => !m.usual)].map(({ meal }) => meal)
  const names = new Set<string>()
  const versions: Meal[] = []
  const first = ordered.filter((meal) => {
    const name = normalize(meal.name)
    if (names.has(name)) versions.push(meal)
    return !names.has(name) && names.add(name)
  })
  return [...first, ...versions].slice(0, limit)
}

export interface Food {
  name: string
  kcalPer100g: number
  macrosPer100g: Macros | null
  /** An ingredient of a recipe, never eaten by itself. */
  onlyCooked?: boolean
}

/** Foods already calculated by weight, latest first, with the last calories used for each name. Then the ones only used in recipes. */
export async function recentFoods(limit: number): Promise<Food[]> {
  const rows = await db.meals.orderBy('createdAt').reverse().limit(FOOD_ROWS).toArray()
  const foods = new Map<string, Food>()
  for (const { name, weight } of rows) {
    const key = normalize(name)
    if (weight && !foods.has(key)) foods.set(key, { name, kcalPer100g: weight.kcalPer100g, macrosPer100g: weight.macrosPer100g })
  }
  const recipes = await db.recipes.toArray()
  for (const { ingredients } of recipes.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))) {
    for (const { name, kcalPer100g, macrosPer100g } of ingredients) {
      const key = normalize(name)
      if (key && !foods.has(key)) foods.set(key, { name, kcalPer100g, macrosPer100g, onlyCooked: true })
    }
  }
  return [...foods.values()].slice(0, limit)
}

/** Returns the id of the new meal. */
export async function addMeal(day: Day, input: MealInput): Promise<string> {
  const meal: Meal = { id: newId(), ...clean(input), batchId: input.batchId ?? null, day, createdAt: nowIso() }
  await db.transaction('rw', db.meals, db.xpEvents, async () => {
    await db.meals.add(meal)
    await recordAction(LOG_MEAL, meal.id)
  })
  return meal.id
}

/** With `day`, moves it to that day. Its XP stays on the day it was registered. */
export async function updateMeal(id: string, input: MealInput, day?: Day): Promise<void> {
  await db.meals.update(id, { ...clean(input), ...(day && { day }) })
}

/** Returns the function that brings the meal and its XP back, or null when it was already deleted. */
export async function deleteMeal(id: string): Promise<(() => Promise<void>) | null> {
  return db.transaction('rw', db.meals, db.xpEvents, async () => {
    const meal = await db.meals.get(id)
    if (!meal) return null
    await db.meals.delete(id)
    const events = await removeRecordEvents(id)
    return () =>
      db.transaction('rw', db.meals, db.xpEvents, async () => {
        await db.meals.put(meal)
        await restoreEvents(events)
      })
  })
}

/** For several registered together. */
export async function setMealsTime(ids: string[], time: string): Promise<void> {
  await db.meals.where('id').anyOf(ids).modify({ time })
}

/** For the undo of several registered together. */
export function deleteMeals(ids: string[]): Promise<void> {
  return db.transaction('rw', db.meals, db.xpEvents, async () => {
    for (const id of ids) await deleteMeal(id)
  })
}

/** Null when no goal is set. */
export const getGoal = () => getSetting<number | null>(GOAL_KEY, null)

export async function setGoal(kcal: number | null): Promise<void> {
  if (kcal !== null && checkKcal(kcal) === 0) throw new RangeError('The goal must be above zero')
  await setSetting(GOAL_KEY, kcal === null ? null : checkKcal(kcal))
}
