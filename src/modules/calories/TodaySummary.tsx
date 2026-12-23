import { useState } from 'react'
import type { Meal } from '@/shared/db'
import type { Day } from '@/shared/lib/dates'
import { formatNumber } from '@/shared/lib/text'
import { useLiveQuery } from '@/shared/lib/useLiveQuery'
import { useToday } from '@/shared/lib/useToday'
import { PlusIcon, TONES } from '@/shared/ui'
import { getGoal, listMeals, totalKcal } from './data'
import { GoalBar } from './GoalBar'
import { MealSheet } from './MealSheet'
import { WaterQuickAdd } from './WaterQuickAdd'

export function TodaySummary() {
  /** Day the sheet was opened on: it stays the same past midnight. */
  const [adding, setAdding] = useState<Day | null>(null)
  return (
    <>
      <DaySummary onAdd={setAdding} />
      {/* Outside of what loads again at midnight. */}
      {adding && <MealSheet day={adding} canRepeat onClose={() => setAdding(null)} />}
    </>
  )
}

function DaySummary({ onAdd }: { onAdd: (day: Day) => void }) {
  const today = useToday()
  const meals = useLiveQuery(() => listMeals(today), today)
  const goal = useLiveQuery(getGoal)
  if (!meals || goal === undefined) return null
  return (
    <div className="flex h-full flex-col justify-between gap-3">
      <div>
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
          <Total meals={meals} goal={goal} />
          <button
            type="button"
            aria-label="Registrar refeição"
            aria-haspopup="dialog"
            className="bg-calories-strong text-on-strong relative z-10 flex min-h-12 items-center gap-1 rounded-full px-4 font-semibold transition-transform active:scale-[0.96]"
            onClick={() => onAdd(today)}
          >
            <PlusIcon size={18} />
            Refeição
          </button>
        </div>
        {goal !== null && meals.length > 0 && (
          <div className="mt-2">
            <GoalBar total={totalKcal(meals)} goal={goal} />
          </div>
        )}
      </div>
      <WaterQuickAdd day={today} />
    </div>
  )
}

function Total({ meals, goal }: { meals: Meal[]; goal: number | null }) {
  if (meals.length === 0) return <p className={TONES.calories.ink}>Nada registrado hoje</p>

  return (
    <p>
      <span className="block text-3xl leading-tight font-extrabold tabular-nums">{formatNumber(totalKcal(meals))}</span>{' '}
      <span className={`text-sm font-medium tabular-nums ${TONES.calories.ink}`}>
        {goal === null ? 'kcal' : `de ${formatNumber(goal)} kcal`}
      </span>
    </p>
  )
}
