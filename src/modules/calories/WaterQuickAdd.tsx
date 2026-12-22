import type { Day } from '@/shared/lib/dates'
import { useLiveQuery } from '@/shared/lib/useLiveQuery'
import { PlusIcon, ProgressBar, TONES, WaterIcon } from '@/shared/ui'
import { registerWater } from './registerWater'
import { formatWater, getWaterGoal, lastWaterMl, listWater, totalWater } from './water'

/** One tap registers the same amount as last time. */
export function WaterQuickAdd({ day }: { day: Day }) {
  const entries = useLiveQuery(() => listWater(day), day)
  const ml = useLiveQuery(lastWaterMl)
  const goal = useLiveQuery(getWaterGoal)
  if (!entries || ml === undefined || goal === undefined) return null
  const total = totalWater(entries)
  return (
    <div>
      <p className={`mb-1.5 flex items-center gap-1.5 text-sm font-medium tabular-nums ${TONES.calories.ink}`}>
        <WaterIcon size={16} />
        <span>
          {/* With the goal it would not fit in one line; the drop says what it is. */}
          <span className={goal === null ? '' : 'sr-only'}>Água: </span>
          {formatWater(total)}
          {goal !== null && ` de ${formatWater(goal)}`}
        </span>
      </p>
      {goal !== null && (
        <div className="mb-2">
          <ProgressBar
            value={total}
            max={goal}
            label="Água do dia"
            valueText={`${formatWater(total)} de ${formatWater(goal)}`}
            fill={TONES.planner.strong}
            track="bg-surface"
          />
        </div>
      )}
      <button
        type="button"
        aria-label={`Registrar ${formatWater(ml)} de água`}
        className="bg-surface text-ink relative z-10 flex min-h-11 w-full items-center justify-center gap-1 rounded-full px-2 text-sm font-semibold tabular-nums transition-transform active:scale-[0.98]"
        onClick={() => registerWater(day, ml)}
      >
        <PlusIcon size={16} />
        {formatWater(ml)}
      </button>
    </div>
  )
}
