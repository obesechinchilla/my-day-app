import { useId, useState } from 'react'
import { formatWater } from './water'

/** What the bottle holds when no goal is set. */
export const BOTTLE_ML = 2000

const OUTLINE = 'M25 12h14v7c0 7 13 10 13 23v58a9 9 0 0 1-9 9H21a9 9 0 0 1-9-9V42c0-13 13-16 13-23Z'
/** Where the water is when the bottle is empty and full. */
const BOTTOM = 109
const TOP = 24
/** Twice the width of the bottle, so it can slide while the water settles. */
const WAVE = 'M-64 0q16-5 32 0t32 0 32 0 32 0V110H-64Z'

/** Fills up to the goal of the day. More water makes it rise, with a drop falling in. */
export function WaterBottle({ total, goal, className = '' }: { total: number; goal: number | null; className?: string }) {
  const clip = useId()
  const max = goal ?? BOTTLE_ML
  const level = Math.min(1, total / max)

  // Only what is registered while on screen is poured, not what was already there.
  const [shown, setShown] = useState(total)
  const [pours, setPours] = useState(0)
  if (shown !== total) {
    setShown(total)
    if (total > shown) setPours(pours + 1)
  }

  return (
    <div
      role="progressbar"
      aria-label="Água do dia"
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={Math.min(total, max)}
      aria-valuetext={goal === null ? formatWater(total) : `${formatWater(total)} de ${formatWater(goal)}`}
      className={className}
    >
      <svg viewBox="0 0 64 112" aria-hidden="true" className="h-full w-full overflow-visible">
        <clipPath id={clip}>
          <path d={OUTLINE} />
        </clipPath>
        <path d={OUTLINE} className="fill-canvas" />
        <g clipPath={`url(#${clip})`}>
          <g
            className="transition-transform duration-1000 ease-out"
            style={{ transform: `translateY(${level > 0 ? BOTTOM - level * (BOTTOM - TOP) : BOTTOM + 6}px)` }}
          >
            <path key={pours} d={WAVE} className={`fill-planner-strong ${pours ? 'animate-wave' : ''}`} />
          </g>
          {pours > 0 && <circle key={pours} cx="32" cy="14" r="4" className="fill-planner-strong animate-pour" />}
          <path d="M19 50v36" className="stroke-surface/60 fill-none" strokeWidth="4" strokeLinecap="round" />
        </g>
        <path d={OUTLINE} className="stroke-planner-strong fill-none" strokeWidth="2.5" />
        <rect x="22" y="3" width="20" height="9" rx="3" className="fill-planner-strong" />
      </svg>
    </div>
  )
}
