import type { Task } from '@/shared/db'
import { CheckIcon } from '@/shared/ui'
import { setTaskDone } from './data'

/** 48px checkbox that completes or reopens a task. */
export function TaskCheck({ task }: { task: Task }) {
  const done = task.completedAt !== null
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={done}
      aria-label={`Concluir ${task.title}`}
      onClick={() => setTaskDone(task.id, !done)}
      className="group grid size-12 shrink-0 place-items-center rounded-full"
    >
      <span
        className={`border-planner-strong grid size-7 place-items-center rounded-full border-2 transition-transform group-active:scale-90 ${done ? 'bg-planner-strong text-on-strong' : ''}`}
      >
        {done && <CheckIcon size={18} />}
      </span>
    </button>
  )
}
