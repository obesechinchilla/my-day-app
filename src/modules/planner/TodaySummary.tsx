import { plural } from '@/shared/lib/text'
import { useLiveQuery } from '@/shared/lib/useLiveQuery'
import { useToday } from '@/shared/lib/useToday'
import { RepeatIcon, showToast } from '@/shared/ui'
import { listOverdue, setTaskDone } from './data'
import { FocusedGoals } from './FocusedGoals'
import { repeatText } from './repeats'
import { TaskCheck } from './TaskCheck'
import { useDayPlan } from './useDayPlan'

const SHOWN = 3

export function TodaySummary() {
  return (
    <>
      <TodayTasks />
      <FocusedGoals />
    </>
  )
}

function TodayTasks() {
  const today = useToday()
  const plan = useDayPlan(today, today)
  const overdue = useLiveQuery(() => listOverdue(today), today)
  if (!plan || !overdue) return <div className="h-12" aria-hidden="true" />
  const { tasks, repeats } = plan
  const earlier = overdue.length > 0 && (
    <p className="text-planner-ink text-sm">{plural(overdue.length, 'tarefa', 'tarefas')} de dias anteriores</p>
  )
  if (tasks.length === 0) {
    return (
      <>
        <p>Dia livre por enquanto. Toque para planejar.</p>
        {earlier}
      </>
    )
  }

  const open = tasks.filter((t) => !t.completedAt)
  const more = open.length - SHOWN
  return (
    <>
      <p className="font-medium tabular-nums">
        {tasks.length - open.length} de {plural(tasks.length, 'concluída', 'concluídas')}
      </p>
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
