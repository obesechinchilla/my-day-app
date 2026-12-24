import { addDays, formatDay, today, type Day } from '@/shared/lib/dates'
import { formatNumber } from '@/shared/lib/text'
import { showToast } from '@/shared/ui'
import { deleteMeal, deleteMeals, totalKcal } from './data'
import type { Eaten } from './recipes'

/** Completes "feita ..." and "registrado ...": "hoje", "ontem" or "em seg., 21 de dez." */
export function onDay(day: Day, reference: Day = today()): string {
  const text = formatDay(day, reference)
  const isNear = [-1, 0, 1].some((offset) => day === addDays(reference, offset))
  return isNear ? text.toLowerCase() : `em ${text}`
}

/** "Registrado", with the day when it is not today, so nothing goes unnoticed to another day. */
export const registered = (word: string, day: Day): string => (day === today() ? word : `${word} ${onDay(day)}`)

/** Each meal has its own message, so the undo of the one before stays. */
const plateGroup = (firstId: string) => `calories.plate.${firstId}`

/** Says that a meal was saved and offers undo. `left` is what remains of its batch; null without one. With `isFirst`, the message of the foods added to it takes its place. */
export function showMealSaved(day: Day, { mealId, name, left }: { mealId: string; name: string; left: number | null }, isFirst = false) {
  const rest = left === null ? '' : left === 0 ? '. Era a última porção' : `. ${left === 1 ? 'Resta' : 'Restam'} ${left}`
  showToast(`${registered('Registrado', day)}: ${name}${rest}`, { undo: () => deleteMeal(mealId), ...(isFirst && { group: plateGroup(mealId) }) })
}

/** `offered` is the calories on the button. A portion prepared with others, e.g. before the recipe was changed, says its own. */
export function showEaten(day: Day, eaten: Eaten, offered: number) {
  const isOther = eaten.kcal !== offered
  showMealSaved(day, isOther ? { ...eaten, name: `${eaten.name}, ${formatNumber(eaten.kcal)} kcal, da marmita pronta` } : eaten)
}

/** One food of a meal registered as several. */
export interface PlateItem {
  mealId: string
  name: string
  kcal: number
  time: string
}

/** Like `showMealSaved`, for foods registered one after the other: a single message, whose undo takes them all back. */
export function showPlateSaved(day: Day, items: PlateItem[]) {
  const text = `${registered('Registrados', day)}: ${items.length} alimentos, ${formatNumber(totalKcal(items))} kcal`
  showToast(text, { undo: () => deleteMeals(items.map((i) => i.mealId)), group: plateGroup(items[0]!.mealId) })
}
