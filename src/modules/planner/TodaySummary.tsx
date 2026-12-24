import { useState } from 'react'
import type { Day } from '@/shared/lib/dates'
import { plural } from '@/shared/lib/text'
import { useLiveQuery } from '@/shared/lib/useLiveQuery'
import { useToday } from '@/shared/lib/useToday'
import { PlusIcon, RepeatIcon, Sheet, showToast } from '@/shared/ui'
import { AddTask } from './AddTask'
import { listOverdue, setTaskDone } from './data'
import { FocusedGoals } from './FocusedGoals'
import { listGoals } from './goals'
import { repeatText } from './repeats'
import { TaskCheck } from './TaskCheck'
import { useDayPlan } from './useDayPlan'

const SHOWN = 3

export function TodaySummary() {
  /** Day the panel was opened on: it stays the same past midnight. */
  const [adding, setAdding] = useState<Day | null>(null)
  return (
    <>
      <TodayTasks onAdd={setAdding} />
      <FocusedGoals />
      {adding && <NewTask day={adding} onClose={() => setAdding(null)} />}
    </>
  )
}

function NewTask({ day, onClose }: { day: Day; onClose: () => void }) {
  const goals = useLiveQuery(listGoals)?.map((v) => v.goal) ?? []
  return (
    <Sheet title="Adicionar tarefa" onClose={onClose}>
      <AddTask day={day} goals={goals.filter((g) => g.status === 'active')} choosesDay onAdded={onClose} />
    </Sheet>
  )
}

function TodayTasks({ onAdd }: { onAdd: (day: Day) => void }) {
  const today = useToday()
  const plan = useDayPlan(today, today)
  const overdue = useLiveQuery(() => listOverdue(today), today)
  if (!plan || !overdue) return <div className="h-12" aria-hidden="true" />
  const { tasks, repeats } = plan
  const earlier = overdue.length > 0 && (
    <p className="text-planner-ink text-sm">{plural(overdue.length, 'tarefa', 'tarefas')} de dias anteriores</p>
  )
  const add = (
    <button
      type="button"
      aria-label="Adicionar tarefa"
      aria-haspopup="dialog"
      className="bg-planner-strong text-on-strong relative z-10 flex min-h-12 shrink-0 items-center gap-1 rounded-full px-4 font-semibold transition-transform active:scale-[0.96]"
      onClick={() => onAdd(today)}
    >
      <PlusIcon size={18} />
      Tarefa
    </button>
  )
  const row = 'flex flex-wrap items-center justify-between gap-x-3 gap-y-2'
  if (tasks.length === 0) {
    return (
      <>
        <div className={row}>
          <p>Dia livre por enquanto</p>
          {add}
        </div>
        {earlier}
      </>
    )
  }

  const open = tasks.filter((t) => !t.completedAt)
  const more = open.length - SHOWN
  return (
    <>
      <div className={row}>
        <p className="font-medium tabular-nums">
          {tasks.length - open.length} de {plural(tasks.length, 'concluída', 'concluídas')}
        </p>
        {add}
      </div>
      {open.length === 0 && <p>Tudo feito por hoje!</p>}
      {open.length > 0 && (
        <ul aria-label="Próximas tarefas" className="mt-1 -ml-2.5">
          {open.slice(0, SHOWN).map((task) => {
            const repeat = task.repeatId && repeats.get(task.repeatId)
            return (
              <li key={task.id} className="flex items-center gap-1">
                <div className="relative z-10">
                  <TaskCheck
                    task={task}
                    onCompleted={() => showToast('Tarefa concluída', { undo: async () => void (await setTaskDone(task.id, false)) })}
                  />
                </div>
                <span className="min-w-0 flex-1 truncate">{task.title}</span>
                {task.time && <span className="text-planner-ink text-sm font-semibold tabular-nums">{task.time}</span>}
                {repeat && (
                  <span className="text-planner-ink shrink-0">
                    <RepeatIcon size={16} />
                    <span className="sr-only">{repeatText(repeat.weekdays)}</span>
                  </span>
                )}
              </li>
            )
          })}
        </ul>
      )}
      {more > 0 && <p className="text-planner-ink text-sm">e mais {plural(more, 'tarefa', 'tarefas')}</p>}
      {earlier}
    </>
  )
}
