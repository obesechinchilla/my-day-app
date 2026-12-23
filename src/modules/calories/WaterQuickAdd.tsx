import type { Day } from '@/shared/lib/dates'
import { useLiveQuery } from '@/shared/lib/useLiveQuery'
import { PlusIcon } from '@/shared/ui'
import { registerWater } from './registerWater'
import { formatWater, getWaterGoal, lastWaterMl, listWater, totalWater } from './water'
import { WaterBottle } from './WaterBottle'

/** One tap registers the same amount as last time. */
export function WaterQuickAdd({ day }: { day: Day }) {
  const entries = useLiveQuery(() => listWater(day), day)
  const ml = useLiveQuery(lastWaterMl)
  const goal = useLiveQuery(getWaterGoal)
  if (!entries || ml === undefined || goal === undefined) return <div aria-hidden="true" className="h-34" />
  const total = totalWater(entries)
  return (
    <div className="bg-surface text-ink flex flex-wrap items-center gap-x-4 gap-y-2 rounded-2xl p-3">
      <WaterBottle key={day} total={total} goal={goal} className="h-28 w-16 shrink-0" />
      <div className="min-w-0 grow basis-28">
        <p className="tabular-nums">
          <span className="block text-sm font-semibold">Água</span>{' '}
          <span className="text-2xl leading-tight font-extrabold">{formatWater(total)}</span>
          {goal !== null && <span className="text-muted font-medium"> de {formatWater(goal)}</span>}
        </p>
        <button
          type="button"
          aria-label={`Registrar ${formatWater(ml)} de água`}
          className="bg-planner-strong text-on-strong relative z-10 mt-2 flex min-h-12 w-full items-center justify-center gap-1 rounded-full px-2 font-semibold tabular-nums transition-transform active:scale-[0.96]"
          onClick={() => registerWater(day, ml)}
        >
          <PlusIcon size={18} />
          {formatWater(ml)}
        </button>
      </div>
    </div>
  )
}
