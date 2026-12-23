import { useState } from 'react'
import type { Goal } from '@/shared/db'
import { formatDay, toDay } from '@/shared/lib/dates'
import { Link } from '@/shared/lib/router'
import { useLiveQuery } from '@/shared/lib/useLiveQuery'
import { useToday } from '@/shared/lib/useToday'
import { Button, ChevronRightIcon, EmptyState, IconButton, PageHeader, PlusIcon } from '@/shared/ui'
import { AdvanceSheet } from './AdvanceSheet'
import { GoalCount } from './GoalCount'
import { HORIZONS, lastAdvanceText, listGoals, type GoalView } from './goals'
import { GoalSheet } from './GoalSheet'
import { Tabs } from './Tabs'

const LIST = 'bg-surface rounded-card divide-line divide-y'

/** Goals in progress by horizon, or with `closed` those that ended. */
export function GoalsScreen({ closed = false }: { closed?: boolean }) {
  const views = useLiveQuery(listGoals)
  return (
    <div className="mx-auto max-w-2xl">
      {closed ? (
        <PageHeader title="Metas encerradas" back="/planejamento/metas" />
      ) : (
        <>
          <PageHeader title="Metas" />
          <Tabs current="goals" />
        </>
      )}
      {views && (closed ? <ClosedGoals views={views} /> : <ActiveGoals views={views} />)}
    </div>
  )
}

function ActiveGoals({ views }: { views: GoalView[] }) {
  const [adding, setAdding] = useState(false)
  const [advancing, setAdvancing] = useState<Goal | null>(null)
  const active = views.filter((v) => v.goal.status === 'active')
  return (
    <>
      <Button icon={PlusIcon} className="mb-4 w-full" onClick={() => setAdding(true)}>
        Nova meta
      </Button>
      {active.length === 0 && (
        <EmptyState title="Nenhuma meta em andamento">Escreva algo que você quer alcançar e anote aqui cada passo que der.</EmptyState>
      )}
      {HORIZONS.map(({ value, name, hint }) => {
        const group = active.filter((v) => v.goal.horizon === value)
        if (!group.length) return null
        return (
          <section key={value} aria-labelledby={`goals-${value}`} className="mb-5">
            <h2 id={`goals-${value}`} className="mb-2 px-1 text-lg font-bold">
              {name} prazo <span className="text-muted text-sm font-normal">{hint.toLowerCase()}</span>
            </h2>
            <ul className={LIST}>
              {group.map((view) => (
                <GoalRow key={view.goal.id} view={view} onAdvance={() => setAdvancing(view.goal)} />
              ))}
            </ul>
          </section>
        )
      })}
      {views.length > active.length && (
        <Link to="/planejamento/metas/historico" className="bg-surface rounded-card flex min-h-14 items-center gap-3 px-4 font-semibold">
          <span className="flex-1">Metas encerradas</span>
          <ChevronRightIcon size={18} />
        </Link>
      )}
      {adding && <GoalSheet views={views} onClose={() => setAdding(false)} />}
      {advancing && <AdvanceSheet goal={advancing} onClose={() => setAdvancing(null)} />}
    </>
  )
}

function GoalRow({ view, onAdvance }: { view: GoalView; onAdvance: () => void }) {
  const { goal, parent, advances } = view
  const today = useToday()
  return (
    <li className="flex items-center gap-1 pr-2">
      <Link to={`/planejamento/metas/${goal.id}`} className="min-w-0 flex-1 px-4 py-3">
        <span className="block font-semibold break-words">{goal.name}</span>
        {parent && <span className="text-muted block text-sm break-words">Parte de {parent.name}</span>}
        <span className="text-muted block text-sm">
          {goal.focused && <span className="text-planner-ink font-semibold">Em foco. </span>}
          {lastAdvanceText(advances[0]?.day ?? null, today)}
        </span>
        <GoalCount view={view} />
      </Link>
      <IconButton label={`Registrar avanço em ${goal.name}`} icon={PlusIcon} className="bg-planner text-planner-ink" onClick={onAdvance} />
    </li>
  )
}

function ClosedGoals({ views }: { views: GoalView[] }) {
  const today = useToday()
  const closed = views
    .filter((v) => v.goal.status !== 'active')
    .sort((a, b) => (b.goal.closedAt ?? '').localeCompare(a.goal.closedAt ?? ''))
  if (!closed.length) return <EmptyState title="Nenhuma meta encerrada" />
  return (
    <ul className={LIST}>
      {closed.map(({ goal }) => (
        <li key={goal.id}>
          <Link to={`/planejamento/metas/${goal.id}`} className="flex min-h-14 items-center gap-3 px-4 py-2">
            <span className="min-w-0 flex-1">
              <span className="block font-semibold break-words">{goal.name}</span>
              <span className="text-muted block text-sm">
                {goal.status === 'achieved' ? 'Conquistada' : 'Deixada de lado'}
                {goal.closedAt && `, ${formatDay(toDay(new Date(goal.closedAt)), today).toLowerCase()}`}
              </span>
            </span>
            <ChevronRightIcon size={18} />
          </Link>
        </li>
      ))}
    </ul>
  )
}
