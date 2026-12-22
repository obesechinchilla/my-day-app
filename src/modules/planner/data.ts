import { db } from '@/shared/db'
import type { Task } from '@/shared/db'
import { recordAction, removeRecordEvents, restoreEvents, undoAction } from '@/shared/gamification'
import { isDay, nowIso, type Day } from '@/shared/lib/dates'
import { newId } from '@/shared/lib/id'
import { COMPLETE_TASK } from './actions'

export interface TaskFields {
  title: string
  day: Day
  /** `HH:MM`; empty or null means no time. */
  time?: string | null
}

function clean({ title, day, time }: TaskFields) {
  const trimmed = title.trim()
  if (!trimmed) throw new Error('A task needs a title')
  if (!isDay(day)) throw new Error(`Invalid day: ${day}`)
  if (time && !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) throw new Error(`Invalid time: ${time}`)
  return { title: trimmed, day, time: time || null }
}

const compare = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0)

/** Open tasks first (by time, then untimed by creation); completed ones last, latest first. */
export function sortTasks(tasks: Task[]): Task[] {
  return [...tasks].sort((a, b) => {
    if (a.completedAt && b.completedAt) return compare(b.completedAt, a.completedAt)
    if (a.completedAt || b.completedAt) return a.completedAt ? 1 : -1
    // "~" sorts after any digit, so untimed tasks come last.
    return compare(a.time ?? '~', b.time ?? '~') || compare(a.createdAt, b.createdAt)
  })
}

export async function listTasks(day: Day): Promise<Task[]> {
  return sortTasks(await db.tasks.where('day').equals(day).toArray())
}

/** Open tasks from days before `today`. */
export function listOverdue(today: Day): Promise<Task[]> {
  return db.tasks.where('day').below(today).filter((t) => !t.completedAt).toArray()
}

export async function addTask(fields: TaskFields): Promise<Task> {
  const task: Task = { id: newId(), ...clean(fields), completedAt: null, createdAt: nowIso() }
  await db.tasks.add(task)
  return task
}

export async function updateTask(id: string, fields: TaskFields): Promise<void> {
  await db.tasks.update(id, clean(fields))
}

export function setTaskDone(id: string, done: boolean): Promise<void> {
  return db.transaction('rw', db.tasks, db.xpEvents, async () => {
    const task = await db.tasks.get(id)
    if (!task || Boolean(task.completedAt) === done) return
    await db.tasks.update(id, { completedAt: done ? nowIso() : null })
    if (done) await recordAction(COMPLETE_TASK, id)
    else await undoAction(COMPLETE_TASK, id)
  })
}

/** Returns a function that puts each task back on its original day. */
export async function moveTasks(ids: string[], day: Day): Promise<() => Promise<void>> {
  const setDays = (days: Map<string, Day>) =>
    db.transaction('rw', db.tasks, async () => {
      for (const [id, d] of days) await db.tasks.update(id, { day: d })
    })
  return db.transaction('rw', db.tasks, async () => {
    const tasks = await db.tasks.where('id').anyOf(ids).toArray()
    await setDays(new Map(tasks.map((t) => [t.id, day])))
    return () => setDays(new Map(tasks.map((t) => [t.id, t.day])))
  })
}

/** Returns a function that restores the task and its XP. */
export function deleteTask(id: string): Promise<() => Promise<void>> {
  return db.transaction('rw', db.tasks, db.xpEvents, async () => {
    const task = await db.tasks.get(id)
    const events = await removeRecordEvents(id)
    await db.tasks.delete(id)
    return () =>
      db.transaction('rw', db.tasks, db.xpEvents, async () => {
        if (task) await db.tasks.put(task)
        await restoreEvents(events)
      })
  })
}
