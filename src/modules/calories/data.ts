import { db, getSetting, setSetting, type Meal } from '@/shared/db'
import { recordAction, removeRecordEvents, restoreEvents } from '@/shared/gamification'
import { nowIso, nowTime, type Day } from '@/shared/lib/dates'
import { newId } from '@/shared/lib/id'
import { normalize, parseDecimal } from '@/shared/lib/text'
import { LOG_MEAL } from './actions'

export const MAX_KCAL = 20_000
const GOAL_KEY = 'calories.goal'
/** Rows read to find recent meals, so the cost stays the same as the history grows. */
const RECENT_ROWS = 200

export interface MealInput {
  name: string
  kcal: number
  /** `HH:MM`; empty means now. */
  time: string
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

const clean = ({ name, kcal, time }: MealInput): MealInput => ({
  name: name.trim() || 'Refeição',
  kcal: checkKcal(kcal),
  time: time || nowTime(),
})

export const totalKcal = (meals: Pick<Meal, 'kcal'>[]): number => meals.reduce((sum, meal) => sum + meal.kcal, 0)

export async function listMeals(day: Day): Promise<Meal[]> {
  const meals = await db.meals.where('day').equals(day).toArray()
  return meals.sort((a, b) => a.time.localeCompare(b.time) || a.createdAt.localeCompare(b.createdAt))
}

/** Latest distinct meals (same name and kcal count as one), most recently registered first. */
export async function recentMeals(limit: number): Promise<Meal[]> {
  const rows = await db.meals.orderBy('createdAt').reverse().limit(RECENT_ROWS).toArray()
  const distinct = new Map<string, Meal>()
  for (const meal of rows) {
    const key = `${normalize(meal.name)}|${meal.kcal}`
    if (!distinct.has(key)) distinct.set(key, meal)
  }
  return [...distinct.values()].slice(0, limit)
}

/** Returns the id of the new meal. */
export async function addMeal(day: Day, input: MealInput): Promise<string> {
  const meal: Meal = { id: newId(), ...clean(input), day, createdAt: nowIso() }
  await db.transaction('rw', db.meals, db.xpEvents, async () => {
    await db.meals.add(meal)
    await recordAction(LOG_MEAL, meal.id)
  })
  return meal.id
}

/** Registers the same meal again on `day`, at the current time. */
export const repeatMeal = (meal: Meal, day: Day): Promise<string> =>
  addMeal(day, { name: meal.name, kcal: meal.kcal, time: nowTime() })

export async function updateMeal(id: string, input: MealInput): Promise<void> {
  await db.meals.update(id, clean(input))
}

/** Returns the function that brings the meal and its XP back. */
export async function deleteMeal(id: string): Promise<() => Promise<void>> {
  return db.transaction('rw', db.meals, db.xpEvents, async () => {
    const meal = await db.meals.get(id)
    await db.meals.delete(id)
    const events = await removeRecordEvents(id)
    return () =>
      db.transaction('rw', db.meals, db.xpEvents, async () => {
        if (meal) await db.meals.put(meal)
        await restoreEvents(events)
      })
  })
}

/** Null when no goal is set. */
export const getGoal = () => getSetting<number | null>(GOAL_KEY, null)

export async function setGoal(kcal: number | null): Promise<void> {
  if (kcal !== null && checkKcal(kcal) === 0) throw new RangeError('The goal must be above zero')
  await setSetting(GOAL_KEY, kcal === null ? null : checkKcal(kcal))
}
