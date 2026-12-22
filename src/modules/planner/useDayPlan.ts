import { useEffect } from 'react'
import type { Day } from '@/shared/lib/dates'
import { useLiveQuery } from '@/shared/lib/useLiveQuery'
import { showToast } from '@/shared/ui'
import { createOccurrences, getDayPlan } from './data'

/** Tasks of a day, creating its repeating ones when needed. Undefined while there is nothing to show yet. */
export function useDayPlan(day: Day, today: Day) {
  const plan = useLiveQuery(() => getDayPlan(day, today), `${day} ${today}`)
  useEffect(() => {
    if (!plan?.incomplete) return
    createOccurrences(day).catch(() => showToast('Não foi possível criar as tarefas que se repetem.'))
  }, [plan, day])
  return plan?.incomplete && plan.tasks.length === 0 ? undefined : plan
}
