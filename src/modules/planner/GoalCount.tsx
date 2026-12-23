import { formatNumber } from '@/shared/lib/text'
import { ProgressBar, TONES } from '@/shared/ui'
import type { GoalView } from './goals'

/** "12 de 20" with a bar, for goals that can be counted. */
export function GoalCount({ view: { goal, total }, track }: { view: GoalView; track?: string }) {
  if (goal.targetCount === null) return null
  const text = `${formatNumber(total)} de ${formatNumber(goal.targetCount)}`
  return (
    <div className="mt-2">
      <ProgressBar value={total} max={goal.targetCount} label={`Progresso de ${goal.name}`} valueText={text} fill={TONES.planner.strong} track={track} />
      <p className="mt-1 text-sm font-semibold tabular-nums">{text}</p>
    </div>
  )
}
