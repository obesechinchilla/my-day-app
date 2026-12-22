import type { Day } from '@/shared/lib/dates'
import { useLiveQuery } from '@/shared/lib/useLiveQuery'
import { PlusIcon, TONES, WaterIcon } from '@/shared/ui'
import { registerWater } from './registerWater'
import { formatWater, lastWaterMl, listWater, totalWater } from './water'

/** One tap registers the same amount as last time. */
export function WaterQuickAdd({ day }: { day: Day }) {
  const entries = useLiveQuery(() => listWater(day), day)
  const ml = useLiveQuery(lastWaterMl)
  if (!entries || ml === undefined) return null
  return (
    <div>
      <p className={`mb-1.5 flex items-center gap-1.5 text-sm font-medium tabular-nums ${TONES.calories.ink}`}>
        <WaterIcon size={16} />
        <span>Água: {formatWater(totalWater(entries))}</span>
      </p>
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
