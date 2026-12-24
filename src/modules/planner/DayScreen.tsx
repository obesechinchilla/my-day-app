import { useEffect, useState, type ReactNode } from 'react'
import type { Task, TaskRepeat } from '@/shared/db'
import { addDays, formatDay, isDay, type Day } from '@/shared/lib/dates'
import { navigate } from '@/shared/lib/router'
import { plural } from '@/shared/lib/text'
import { useLiveQuery } from '@/shared/lib/useLiveQuery'
import { isTapOnNextRow } from '@/shared/lib/tapGuard'
import { useToday } from '@/shared/lib/useToday'
import { ArrowRightIcon, BackToToday, Button, DaySwitcher, EmptyState, PageHeader, RepeatIcon, showToast, TargetIcon } from '@/shared/ui'
import { AddTask } from './AddTask'
import { listOverdue, listUpcoming, moveTasks, setTaskDone } from './data'
import { EditTask } from './EditTask'
import { listGoals } from './goals'
import { movedText } from './movedText'
import { repeatText } from './repeats'
import { Tabs } from './Tabs'
import { TaskCheck } from './TaskCheck'
import { useDayPlan } from './useDayPlan'

/** Where the quick move of an open task goes, depending on the day on screen. */
function quickMove(day: Day, today: Day) {
  if (day < today) return { to: today, label: 'Trazer para hoje', short: 'Hoje' }
  const to = addDays(day, 1)
  return day === today
    ? { to, label: 'Passar para amanhã', short: 'Amanhã' }
    : { to, label: 'Passar para o dia seguinte', short: 'Seguinte' }
}

async function move(tasks: Task[], to: Day, today: Day) {
  const undo = await moveTasks(tasks.map((t) => t.id), to)
  const [only] = tasks
  const text =
    only && tasks.length === 1
      ? await movedText(only.id, to, today)
      : `${tasks.length} tarefas movidas para ${formatDay(to, today).toLowerCase()}`
  showToast(text, { undo })
}

/** Where the task goes depends on `day`, the one on screen. With `toToday`, always there. */
function MoveButton({ task, day, today, toToday }: { task: Task; day: Day; today: Day; toToday?: boolean }) {
  const { to, label, short } = toToday ? { to: today, label: 'Trazer para hoje', short: 'Hoje' } : quickMove(day, today)
  return (
    <button
      type="button"
      aria-label={`${label}: ${task.title}`}
      onClick={(e) => {
        if (!isTapOnNextRow(task.id, e.currentTarget.closest('ul, ol'), e.timeStamp)) void move([task], to, today)
      }}
      className="text-planner-ink grid min-h-12 min-w-16 shrink-0 place-items-center content-center rounded-xl px-1 text-xs font-semibold"
    >
      <ArrowRightIcon size={20} />
      {short}
    </button>
  )
}

const OVERDUE_SHOWN = 5

function OverdueBlock({ today, onEdit }: { today: Day; onEdit: (task: Task) => void }) {
  const overdue = useLiveQuery(() => listOverdue(today), today)
  if (!overdue?.length) return null
  const more = overdue.length - OVERDUE_SHOWN
  return (
    <section aria-label="De dias anteriores" className="bg-planner rounded-card mb-4 py-3 pr-1 pl-1">
      <h2 className="text-planner-ink px-3 font-bold">De dias anteriores</h2>
      <ul>
        {overdue.slice(0, OVERDUE_SHOWN).map((task) => (
          <li key={task.id} className="flex items-center gap-1">
            <TaskCheck
              task={task}
              onCompleted={() => showToast('Tarefa concluída', { undo: async () => void (await setTaskDone(task.id, false)) })}
            />
            <button
              type="button"
              aria-label={`Editar ${task.title}`}
              aria-haspopup="dialog"
              onClick={() => onEdit(task)}
              className="min-h-12 min-w-0 flex-1 truncate text-left font-medium"
            >
              {task.title}
            </button>
            <MoveButton task={task} day={task.day} today={today} />
          </li>
        ))}
      </ul>
      {more > 0 && <p className="text-planner-ink px-3 text-sm">e mais {plural(more, 'tarefa', 'tarefas')}</p>}
      {overdue.length > 1 && (
        <Button variant="secondary" onClick={() => move(overdue, today, today)} className="mt-2 ml-3 px-4">
          Trazer todas para hoje
        </Button>
      )}
    </section>
  )
}

const UPCOMING_SHOWN = 5

/** What was left for later, so it does not have to be looked for day by day. */
function UpcomingBlock({ today, onEdit }: { today: Day; onEdit: (task: Task) => void }) {
  const upcoming = useLiveQuery(() => listUpcoming(today), today)
  const [all, setAll] = useState(false)
  if (!upcoming?.length) return null
  const more = all ? 0 : upcoming.length - UPCOMING_SHOWN
  return (
    <section aria-labelledby="upcoming" className="mt-6">
      <h2 id="upcoming" className="text-muted mb-2 px-1 text-sm font-bold">
        Próximos dias
      </h2>
      <ul className={LIST}>
        {(all ? upcoming : upcoming.slice(0, UPCOMING_SHOWN)).map((task) => {
          const when = [formatDay(task.day, today), task.time].filter(Boolean).join(', ')
          return (
            <li key={task.id} className="flex items-center pr-1 pl-4">
              <button
                type="button"
                aria-label={`Editar ${task.title}, ${when}`}
                aria-haspopup="dialog"
                onClick={() => onEdit(task)}
                className="min-h-14 min-w-0 flex-1 py-2 text-left"
              >
                <span className="block font-medium break-words">{task.title}</span>
                <span className="text-planner-ink block text-sm font-semibold tabular-nums first-letter:uppercase">{when}</span>
              </button>
              <MoveButton task={task} day={task.day} today={today} toToday />
            </li>
          )
        })}
      </ul>
      {more > 0 && (
        <Button variant="ghost" className="mt-2 w-full" onClick={() => setAll(true)}>
          Ver mais {plural(more, 'tarefa', 'tarefas')}
        </Button>
      )}
    </section>
  )
}

interface TaskRowProps {
  task: Task
  repeat?: TaskRepeat
  /** Name of its goal. */
  goal?: string
  onEdit: () => void
  children?: ReactNode
}

function TaskRow({ task, repeat, goal, onEdit, children }: TaskRowProps) {
  const label = [`Editar ${task.title}`, task.time, repeat && repeatText(repeat.weekdays), goal && `meta ${goal}`].filter(Boolean).join(', ')
  return (
    <li className="flex items-center px-1">
      <TaskCheck task={task} />
      <button
        type="button"
        aria-label={label}
        aria-haspopup="dialog"
        onClick={onEdit}
        className="min-h-14 min-w-0 flex-1 px-1 py-2 text-left"
      >
        <span className={`block break-words ${task.completedAt ? 'text-muted line-through' : 'font-medium'}`}>{task.title}</span>
        {goal && (
          <span className="text-muted flex items-center gap-1.5 text-sm">
            <TargetIcon size={16} />
            <span className="min-w-0 truncate">{goal}</span>
          </span>
        )}
        {(task.time || repeat) && (
          <span className="text-planner-ink flex items-center gap-1.5 text-sm font-semibold tabular-nums">
            {task.time && <span>{task.time}</span>}
            {repeat && <RepeatIcon size={16} />}
          </span>
        )}
      </button>
      {children}
    </li>
  )
}

const LIST = 'bg-surface rounded-card divide-line divide-y'

export function DayScreen({ asked }: { asked?: string }) {
  const today = useToday()
  const day = isDay(asked) ? asked : today
  const { tasks, repeats } = useDayPlan(day, today) ?? {}
  const [editing, setEditing] = useState<{ task: Task; repeat?: TaskRepeat } | null>(null)

  const goals = useLiveQuery(listGoals)?.map((v) => v.goal) ?? []
  const goalOf = (task: Task) => goals.find((g) => g.id === task.goalId)?.name
  const repeatOf = (task: Task) => (task.repeatId ? repeats?.get(task.repeatId) : undefined)
  const open = tasks?.filter((t) => !t.completedAt) ?? []
  const done = tasks?.filter((t) => t.completedAt) ?? []

  // Today has no day in the address, so the screen follows midnight.
  const goTo = (next: Day) => navigate(next === today ? '/planejamento' : `/planejamento/${next}`, { replace: true })

  // A day opened as "Amanhã" becomes today at midnight, and from then on must follow the next one too.
  const isTodayInAddress = asked === today
  useEffect(() => {
    if (isTodayInAddress) navigate('/planejamento', { replace: true })
  }, [isTodayInAddress])

  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title="Metas">
        <BackToToday day={day} today={today} onChange={goTo} />
      </PageHeader>
      <Tabs current="day" />
      <DaySwitcher day={day} today={today} onChange={goTo} />
      <AddTask day={day} goals={goals.filter((g) => g.status === 'active')} choosesDay={day === today} />
      {day === today && <OverdueBlock today={today} onEdit={(task) => setEditing({ task, repeat: repeatOf(task) })} />}

      {tasks?.length === 0 && (
        <EmptyState title={day === today ? 'Nada planejado para hoje' : 'Nada planejado para este dia'}>
          Escreva a primeira tarefa no campo acima.
        </EmptyState>
      )}
      {open.length > 0 && (
        <ul aria-label="Tarefas em aberto" className={LIST}>
          {open.map((task) => (
            <TaskRow
              key={task.id}
              task={task}
              repeat={repeatOf(task)}
              goal={goalOf(task)}
              onEdit={() => setEditing({ task, repeat: repeatOf(task) })}
            >
              <MoveButton task={task} day={day} today={today} />
            </TaskRow>
          ))}
        </ul>
      )}
      {done.length > 0 && (
        <section className="mt-6">
          <h2 className="text-muted mb-2 px-1 text-sm font-bold">Concluídas ({done.length})</h2>
          <ul aria-label="Tarefas concluídas" className={LIST}>
            {done.map((task) => (
              <TaskRow
                key={task.id}
                task={task}
                repeat={repeatOf(task)}
                goal={goalOf(task)}
                onEdit={() => setEditing({ task, repeat: repeatOf(task) })}
              />
            ))}
          </ul>
        </section>
      )}

      {day === today && <UpcomingBlock today={today} onEdit={(task) => setEditing({ task, repeat: repeatOf(task) })} />}

      {editing && <EditTask {...editing} goals={goals} today={today} onClose={() => setEditing(null)} />}
    </div>
  )
}
