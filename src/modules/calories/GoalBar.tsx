import { formatNumber } from '@/shared/lib/text'
import { ProgressBar, TONES } from '@/shared/ui'

/** Same look below and above the goal. */
export function GoalBar({ total, goal }: { total: number; goal: number }) {
  return (
    <ProgressBar
      value={total}
      max={goal}
      label="Calorias do dia"
      valueText={`${formatNumber(total)} de ${formatNumber(goal)} kcal`}
      fill={TONES.calories.strong}
      track="bg-surface"
    />
  )
}
