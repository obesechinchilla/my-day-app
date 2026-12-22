import type { Meal } from '@/shared/db'
import { formatNumber } from '@/shared/lib/text'
import { useLiveQuery } from '@/shared/lib/useLiveQuery'
import { useToday } from '@/shared/lib/useToday'
import { TONES } from '@/shared/ui'
import { getGoal, listMeals, totalKcal } from './data'
import { GoalBar } from './GoalBar'
import { WaterQuickAdd } from './WaterQuickAdd'

export function TodaySummary() {
  const today = useToday()
  const meals = useLiveQuery(() => listMeals(today), today)
  const goal = useLiveQuery(getGoal)
  if (!meals || goal === undefined) return null
  return (
    <div className="flex h-full flex-col justify-between gap-3">
      <div>
        <Total meals={meals} goal={goal} />
      </div>
      <WaterQuickAdd day={today} />
    </div>
  )
}

function Total({ meals, goal }: { meals: Meal[]; goal: number | null }) {
  if (meals.length === 0) return <p className={TONES.calories.ink}>Nada registrado hoje</p>

  const total = totalKcal(meals)
  return (
    <>
      <p>
        <span className="block text-3xl leading-tight font-extrabold tabular-nums">{formatNumber(total)}</span>{' '}
        <span className={`text-sm font-medium tabular-nums ${TONES.calories.ink}`}>
          {goal === null ? 'kcal' : `de ${formatNumber(goal)} kcal`}
        </span>
      </p>
      {goal !== null && (
        <div className="mt-2">
          <GoalBar total={total} goal={goal} />
        </div>
      )}
    </>
  )
}
