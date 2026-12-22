/** A local calendar day, always `YYYY-MM-DD`. Never derived from UTC. */
export type Day = string

const pad = (n: number) => String(n).padStart(2, '0')

export function toDay(date: Date): Day {
  return `${String(date.getFullYear()).padStart(4, '0')}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

export const today = (): Day => toDay(new Date())

/** Noon avoids gaps and repeats around daylight saving changes. */
export function dayToDate(day: Day): Date {
  const [y = 1970, m = 1, d = 1] = day.split('-').map(Number)
  return new Date(y, m - 1, d, 12)
}

export function addDays(day: Day, amount: number): Day {
  const date = dayToDate(day)
  date.setDate(date.getDate() + amount)
  return toDay(date)
}

/** Monday of the week that contains `day`; identifies the week. */
export function weekStart(day: Day): Day {
  return addDays(day, -((dayToDate(day).getDay() + 6) % 7))
}

export function isDay(value: unknown): value is Day {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && toDay(dayToDate(value)) === value
}

/** Local time as `HH:MM`. */
export function toTime(date: Date): string {
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`
}

export const nowTime = () => toTime(new Date())
export const nowIso = () => new Date().toISOString()

/** "Hoje", "Ontem", "Amanhã" or "seg., 3 de mar." */
export function formatDay(day: Day, reference: Day = today()): string {
  if (day === reference) return 'Hoje'
  if (day === addDays(reference, -1)) return 'Ontem'
  if (day === addDays(reference, 1)) return 'Amanhã'
  const sameYear = day.slice(0, 4) === reference.slice(0, 4)
  return dayToDate(day).toLocaleDateString('pt-BR', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    ...(sameYear ? {} : { year: 'numeric' }),
  })
}

/** "terça-feira, 22 de dezembro" */
export function formatLongDay(day: Day): string {
  return dayToDate(day).toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })
}
