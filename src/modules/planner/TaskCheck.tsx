import type { MouseEvent } from 'react'
import type { Task } from '@/shared/db'
import { CheckIcon, showToast } from '@/shared/ui'
import { setTaskDone } from './data'

/** The row leaves the list when checked and the next one takes its place, under the same finger. */
const DOUBLE_TAP_MS = 400
let last: { taskId: string; list: Element | null; at: number } | null = null

/** The same task can be reopened right away; only another one of the same list is guarded. */
function isDoubleTap(taskId: string, list: Element | null, at: number) {
  const again = last !== null && taskId !== last.taskId && list === last.list && at - last.at < DOUBLE_TAP_MS
  // A repeated tap, or a key held down, keeps the guard up.
  last = { taskId: again && last ? last.taskId : taskId, list, at }
  return again
}

/** Where the focus goes when the row leaves the list: a neighbour, else the screen. */
function nextFocus(button: HTMLElement) {
  const checks = [...(button.closest('ul')?.querySelectorAll<HTMLElement>('[role="checkbox"]') ?? [])]
  const index = checks.indexOf(button)
  return checks[index + 1] ?? checks[index - 1] ?? button.closest('main')
}

interface TaskCheckProps {
  task: Task
  /** Called after the task is completed, not when it is reopened. */
  onCompleted?: () => void
}

/** 48px checkbox that completes or reopens a task. */
export function TaskCheck({ task, onCompleted }: TaskCheckProps) {
  const done = task.completedAt !== null

  async function toggle(event: MouseEvent<HTMLButtonElement>) {
    if (isDoubleTap(task.id, event.currentTarget.closest('ul'), event.timeStamp)) return
    // Clicks made with the keyboard have no count.
    const focusNext = event.detail === 0 ? nextFocus(event.currentTarget) : null
    const undo = await setTaskDone(task.id, !done)
    focusNext?.focus({ preventScroll: focusNext.tagName === 'MAIN' })
    if (!done) onCompleted?.()
    else if (undo) showToast('Tarefa reaberta', { undo })
  }

  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={done}
      aria-label={`Concluir ${task.title}`}
      onClick={toggle}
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
