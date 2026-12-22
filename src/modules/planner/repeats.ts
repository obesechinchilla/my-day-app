import type { Task, TaskRepeat } from '@/shared/db'
import { addDays, dayToDate, formatDay, type Day } from '@/shared/lib/dates'

/** Rules of repeating tasks: only calculations and texts, no database. */

/** Monday first, as shown on screen. Values follow `Date.getDay()`. */
export const WEEKDAYS = [
  { value: 1, letter: 'S', short: 'seg.', name: 'segunda-feira' },
  { value: 2, letter: 'T', short: 'ter.', name: 'terça-feira' },
  { value: 3, letter: 'Q', short: 'qua.', name: 'quarta-feira' },
  { value: 4, letter: 'Q', short: 'qui.', name: 'quinta-feira' },
  { value: 5, letter: 'S', short: 'sex.', name: 'sexta-feira' },
  { value: 6, letter: 'S', short: 'sáb.', name: 'sábado' },
  { value: 0, letter: 'D', short: 'dom.', name: 'domingo' },
]
export const EVERY_DAY = [0, 1, 2, 3, 4, 5, 6]
export const WORK_DAYS = [1, 2, 3, 4, 5]

export const sameDays = (a: number[], b: number[]) => a.length === b.length && a.every((d) => b.includes(d))

export const isOnWeekday = (weekdays: number[], day: Day) => weekdays.includes(dayToDate(day).getDay())

export function occursOn(repeat: TaskRepeat, day: Day): boolean {
  return (
    day >= repeat.startDay &&
    (repeat.endDay === null || day <= repeat.endDay) &&
    isOnWeekday(repeat.weekdays, day) &&
    !repeat.skippedDays.includes(day)
  )
}

/** Same id for the same day, so an occurrence is never created twice. */
export const occurrenceId = (repeat: TaskRepeat, day: Day) => `${repeat.id}:${day}`

/** Day the rule created the task for, even if it was moved. Null for a single task that started a rule. */
export function originDay(task: Task): Day | null {
  const prefix = `${task.repeatId}:`
  return task.id.startsWith(prefix) ? task.id.slice(prefix.length) : null
}

/** First chosen weekday from `day` on. */
export function firstDay(weekdays: number[], day: Day): Day {
  for (let i = 0; i < 7; i++) if (isOnWeekday(weekdays, addDays(day, i))) return addDays(day, i)
  return day
}

/** "repete seg., qua. e sex." */
export function repeatText(weekdays: number[]): string {
  if (sameDays(weekdays, EVERY_DAY)) return 'repete todo dia'
  if (sameDays(weekdays, WORK_DAYS)) return 'repete nos dias úteis'
  const names = WEEKDAYS.filter((d) => weekdays.includes(d.value)).map((d) => d.short)
  const last = names.pop()
  return `repete ${names.length ? `${names.join(', ')} e ${last}` : last}`
}

/** "Repete seg. e qua., a partir de amanhã" */
export function startText(weekdays: number[], first: Day, today: Day): string {
  return `R${repeatText(weekdays).slice(1)}, a partir de ${formatDay(first, today).toLowerCase()}`
}
