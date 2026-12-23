import { useId } from 'react'
import type { Goal } from '@/shared/db'

interface GoalSelectProps {
  label: string
  /** Text of the choice for none. */
  none: string
  goals: Goal[]
  value: string | null
  onChange: (id: string | null) => void
}

export function GoalSelect({ label, none, goals, value, onChange }: GoalSelectProps) {
  const id = useId()
  return (
    <div className="min-w-0">
      <label htmlFor={id} className="mb-1.5 block text-sm font-semibold">
        {label}
      </label>
      <select
        id={id}
        // The goal may have been deleted since it was chosen.
        value={goals.some((g) => g.id === value) ? value! : ''}
        onChange={(e) => onChange(e.target.value || null)}
        className="border-control bg-surface text-ink h-12 w-full min-w-0 rounded-xl border px-3.5 text-base"
      >
        <option value="">{none}</option>
        {goals.map((goal) => (
          <option key={goal.id} value={goal.id}>
            {goal.name}
          </option>
        ))}
      </select>
    </div>
  )
}
