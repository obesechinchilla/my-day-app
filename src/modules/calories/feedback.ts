import { addDays, formatDay, today, type Day } from '@/shared/lib/dates'
import { showToast } from '@/shared/ui'
import { deleteMeal } from './data'

/** Completes "feita ..." and "registrado ...": "hoje", "ontem" or "em seg., 21 de dez." */
export function onDay(day: Day, reference: Day = today()): string {
  const text = formatDay(day, reference)
  const isNear = [-1, 0, 1].some((offset) => day === addDays(reference, offset))
  return isNear ? text.toLowerCase() : `em ${text}`
}

/** "Registrado", with the day when it is not today, so nothing goes unnoticed to another day. */
export const registered = (word: string, day: Day): string => (day === today() ? word : `${word} ${onDay(day)}`)

/** Says that a meal was saved and offers undo. `left` is what remains of its batch; null without one. */
export function showMealSaved(day: Day, { mealId, name, left }: { mealId: string; name: string; left: number | null }) {
  const rest = left === null ? '' : left === 0 ? '. Era a última porção' : `. ${left === 1 ? 'Resta' : 'Restam'} ${left}`
  showToast(`${registered('Registrado', day)}: ${name}${rest}`, { undo: () => deleteMeal(mealId) })
}
