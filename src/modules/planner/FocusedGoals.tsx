import { useState } from 'react'
import type { Goal } from '@/shared/db'
import { Link } from '@/shared/lib/router'
import { useLiveQuery } from '@/shared/lib/useLiveQuery'
import { useToday } from '@/shared/lib/useToday'
import { IconButton, PlusIcon } from '@/shared/ui'
import { AdvanceSheet } from './AdvanceSheet'
import { GoalCount } from './GoalCount'
import { lastAdvanceText, listGoals } from './goals'

/** Up to three goals on "Hoje", each ready for a new advance. */
export function FocusedGoals() {
  const today = useToday()
  const focused = useLiveQuery(listGoals)?.filter((v) => v.goal.focused)
  const [advancing, setAdvancing] = useState<Goal | null>(null)
  if (!focused?.length) return null
  return (
    <>
      <ul aria-label="Metas em foco" className="bg-surface text-ink divide-line mt-3 divide-y rounded-2xl">
        {focused.map((view) => {
          const { goal, advances } = view
          return (
            <li key={goal.id} className="flex items-center gap-1 pr-1.5">
              <Link to={`/planejamento/metas/${goal.id}`} className="relative z-10 min-w-0 flex-1 py-2 pl-3">
                <span className="line-clamp-2 font-semibold break-words">{goal.name}</span>
                <span className="text-muted block text-sm">{lastAdvanceText(advances[0]?.day ?? null, today)}</span>
                <GoalCount view={view} />
              </Link>
              <IconButton
                label={`Registrar avanço em ${goal.name}`}
                icon={PlusIcon}
                className="bg-planner-strong text-on-strong relative z-10"
                onClick={() => setAdvancing(goal)}
              />
            </li>
          )
        })}
      </ul>
      {advancing && <AdvanceSheet goal={advancing} onClose={() => setAdvancing(null)} />}
    </>
  )
}
