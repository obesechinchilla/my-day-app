import { plural } from '@/shared/lib/text'
import { useLiveQuery } from '@/shared/lib/useLiveQuery'
import { useToday } from '@/shared/lib/useToday'
import { listTasks } from './data'
import { TaskCheck } from './TaskCheck'

const SHOWN = 3

export function TodaySummary() {
  const today = useToday()
  const tasks = useLiveQuery(() => listTasks(today), today)
  if (!tasks) return <div className="h-12" aria-hidden="true" />
  if (tasks.length === 0) return <p>Dia livre por enquanto. Toque para planejar.</p>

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
          {open.slice(0, SHOWN).map((task) => (
            <li key={task.id} className="flex items-center gap-1">
              <div className="relative z-10">
                <TaskCheck task={task} />
              </div>
              <span className="min-w-0 flex-1 truncate">{task.title}</span>
              {task.time && <span className="text-planner-ink text-sm font-semibold tabular-nums">{task.time}</span>}
            </li>
          ))}
        </ul>
      )}
      {more > 0 && <p className="text-planner-ink text-sm">e mais {plural(more, 'tarefa', 'tarefas')}</p>}
    </>
  )
}
