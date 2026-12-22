import { addDays, formatDay, type Day } from '@/shared/lib/dates'
import { hasTwinOn } from './data'

/** Message after moving one task; says when the day already had the same repeating task. */
export async function movedText(id: string, to: Day, today: Day): Promise<string> {
  if (!(await hasTwinOn(id, to))) return `Tarefa movida para ${formatDay(to, today).toLowerCase()}`
  const when = to === today || to === addDays(today, 1) ? formatDay(to, today) : 'Nesse dia'
  return `${when} ela já se repete. Ficaram duas.`
}
