import { db } from '@/shared/db'
import type { Task, TaskRepeat } from '@/shared/db'
import { recordAction, removeRecordEvents, restoreEvents, undoAction } from '@/shared/gamification'
import { addDays, isDay, nowIso, today, type Day } from '@/shared/lib/dates'
import { newId } from '@/shared/lib/id'
import { COMPLETE_TASK } from './actions'
import { isOnWeekday, occurrenceId, occursOn, originDay } from './repeats'

export interface TaskFields {
  title: string
  day: Day
  /** `HH:MM`; empty or null means no time. */
  time?: string | null
  /** Null for no goal; missing leaves it as it is. */
  goalId?: string | null
}

function clean({ title, day, time, goalId }: TaskFields) {
  const trimmed = title.trim()
  if (!trimmed) throw new Error('A task needs a title')
  if (!isDay(day)) throw new Error(`Invalid day: ${day}`)
  if (time && !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) throw new Error(`Invalid time: ${time}`)
  return { title: trimmed, day, time: time || null, ...(goalId === undefined ? {} : { goalId: goalId || null }) }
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

/**
 * Open tasks from days before `today`. Occurrences still on the day of their rule are left out: they come
 * back by themselves, so they never pile up. One moved by hand, or the task that started a rule, does not.
 */
export function listOverdue(today: Day): Promise<Task[]> {
  return db.tasks.where('day').below(today).filter((t) => !t.completedAt && originDay(t) !== t.day).toArray()
}

/**
 * Open tasks from days after `today`, soonest first. Occurrences on the day of their rule are left out, as in
 * `listOverdue`: they come by themselves, and only the days already looked at have them.
 */
export async function listUpcoming(today: Day): Promise<Task[]> {
  const tasks = await db.tasks.where('day').above(today).filter((t) => !t.completedAt && originDay(t) !== t.day).toArray()
  return sortTasks(tasks).sort((a, b) => compare(a.day, b.day))
}

export async function addTask(fields: TaskFields): Promise<Task> {
  const task: Task = { id: newId(), goalId: null, ...clean(fields), completedAt: null, repeatId: null, createdAt: nowIso() }
  await db.tasks.add(task)
  return task
}

export async function updateTask(id: string, fields: TaskFields): Promise<void> {
  await db.tasks.update(id, clean(fields))
}

/** Returns the undo of a reopened task, which keeps the day its XP belongs to; null otherwise. */
export function setTaskDone(id: string, done: boolean): Promise<(() => Promise<void>) | null> {
  return db.transaction('rw', db.tasks, db.xpEvents, async () => {
    const task = await db.tasks.get(id)
    if (!task || Boolean(task.completedAt) === done) return null
    await db.tasks.update(id, { completedAt: done ? nowIso() : null })
    if (done) {
      await recordAction(COMPLETE_TASK, id)
      return null
    }
    const events = await undoAction(COMPLETE_TASK, id)
    return () =>
      db.transaction('rw', db.tasks, db.xpEvents, async () => {
        // The task may have been deleted since.
        if (await db.tasks.update(id, { completedAt: task.completedAt })) await restoreEvents(events)
      })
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

/** Whether the rule of the task has its own occurrence on `day`, so there are two of them there. */
export function hasTwinOn(id: string, day: Day): Promise<boolean> {
  return db.transaction('r', db.tasks, db.taskRepeats, async () => {
    const task = await db.tasks.get(id)
    const repeat = task?.repeatId && (await db.taskRepeats.get(task.repeatId))
    if (!repeat || occurrenceId(repeat, day) === id) return false
    const twin = await db.tasks.get(occurrenceId(repeat, day))
    return twin ? twin.day === day : occursOn(repeat, day)
  })
}

/** Returns a function that restores the task and its XP. A repeating task is deleted only on its day. */
export function deleteTask(id: string): Promise<(() => Promise<void>) | null> {
  return db.transaction('rw', db.tasks, db.taskRepeats, db.xpEvents, async () => {
    const task = await db.tasks.get(id)
    if (!task) return null
    const events = await removeRecordEvents(id)
    await db.tasks.delete(id)
    const { repeatId } = task
    const skipped = originDay(task)
    if (repeatId && skipped) await setSkipped(repeatId, (days) => [...days, skipped])
    return () =>
      db.transaction('rw', db.tasks, db.taskRepeats, db.xpEvents, async () => {
        await db.tasks.put(task)
        if (repeatId && skipped) await setSkipped(repeatId, (days) => days.filter((d) => d !== skipped))
        await restoreEvents(events)
      })
  })
}

/* ---------- Repeating tasks ---------- */

async function setSkipped(repeatId: string, change: (days: Day[]) => Day[]) {
  const repeat = await db.taskRepeats.get(repeatId)
  if (repeat) await db.taskRepeats.update(repeatId, { skippedDays: change(repeat.skippedDays) })
}

function cleanWeekdays(weekdays: number[]) {
  const days = [...new Set(weekdays)].sort()
  if (!days.length || !days.every((d) => Number.isInteger(d) && d >= 0 && d <= 6)) throw new Error('Invalid weekdays')
  return days
}

/** Occurrences of `day` that don't exist yet. One that was moved still exists, with its original id. */
async function missingOccurrences(repeats: TaskRepeat[], day: Day): Promise<Task[]> {
  const due = repeats.filter((r) => occursOn(r, day))
  const found = await db.tasks.bulkGet(due.map((r) => occurrenceId(r, day)))
  return due
    .filter((_, i) => !found[i])
    .map((r) => ({
      id: occurrenceId(r, day),
      title: r.title,
      day,
      time: r.time,
      completedAt: null,
      repeatId: r.id,
      goalId: r.goalId,
      // The rule's own instant keeps the same order every day.
      createdAt: r.createdAt,
    }))
}

export interface DayPlan {
  tasks: Task[]
  /** Rules still going on, by id. */
  repeats: Map<string, TaskRepeat>
  /** Some occurrence of the day has to be created with `createOccurrences`. */
  incomplete: boolean
}

export function getDayPlan(day: Day, today: Day): Promise<DayPlan> {
  return db.transaction('r', db.tasks, db.taskRepeats, async () => {
    const repeats = await db.taskRepeats.toArray()
    return {
      tasks: await listTasks(day),
      repeats: new Map(repeats.filter((r) => r.endDay === null).map((r) => [r.id, r])),
      incomplete: day >= today && (await missingOccurrences(repeats, day)).length > 0,
    }
  })
}

/** Creates the missing occurrences of `day`. Safe to repeat and to run twice at once; past days are ignored. */
export async function createOccurrences(day: Day): Promise<void> {
  if (day < today()) return
  await db.transaction('rw', db.tasks, db.taskRepeats, async () => {
    await db.tasks.bulkAdd(await missingOccurrences(await db.taskRepeats.toArray(), day))
  })
}

function newRepeat(fields: TaskFields, weekdays: number[], skippedDays: Day[]): TaskRepeat {
  const { day, ...shared } = clean(fields)
  return {
    id: newId(),
    goalId: null,
    ...shared,
    weekdays: cleanWeekdays(weekdays),
    startDay: day,
    endDay: null,
    skippedDays,
    createdAt: nowIso(),
  }
}

/** Creates only the rule, starting on `fields.day`; occurrences are created when their day is looked at. */
export async function addRepeat(fields: TaskFields, weekdays: number[]): Promise<TaskRepeat> {
  const repeat = newRepeat(fields, weekdays, [])
  await db.taskRepeats.add(repeat)
  return repeat
}

/**
 * Saves a single task and makes it the first of a new rule. It keeps its id (and XP), so its day is skipped.
 * Does nothing if the task already has a rule going on, so it is safe to repeat.
 */
export function startRepeating(id: string, fields: TaskFields, weekdays: number[]): Promise<void> {
  return db.transaction('rw', db.tasks, db.taskRepeats, async () => {
    const task = await db.tasks.get(id)
    const current = task?.repeatId && (await db.taskRepeats.get(task.repeatId))
    if (!task || (current && current.endDay === null)) return
    const repeat = newRepeat({ goalId: task.goalId, ...fields }, weekdays, [fields.day])
    await db.taskRepeats.add(repeat)
    await db.tasks.update(id, { ...clean(fields), repeatId: repeat.id })
  })
}

/**
 * Saves an occurrence and applies title, time and weekdays to the rule and to open occurrences
 * from its day on. `fields.day` moves only this one, which stays even if its weekday was removed.
 */
export function updateFromTask(id: string, fields: TaskFields, weekdays: number[]): Promise<void> {
  return db.transaction('rw', db.tasks, db.taskRepeats, async () => {
    const task = await db.tasks.get(id)
    const repeat = task?.repeatId && (await db.taskRepeats.get(task.repeatId))
    if (!task || !repeat) return
    const { day, ...shared } = clean(fields)
    const next: TaskRepeat = { ...repeat, ...shared, weekdays: cleanWeekdays(weekdays), skippedDays: [...repeat.skippedDays] }

    // Days between today and this one keep the old rule.
    const now = today()
    for (let d = now; d < task.day; d = addDays(d, 1)) {
      await db.tasks.bulkAdd(await missingOccurrences([repeat], d))
      if (occursOn(next, d) && !occursOn(repeat, d)) next.skippedDays.push(d)
    }

    await db.taskRepeats.put(next)
    const later = await db.tasks
      .where('repeatId')
      .equals(repeat.id)
      .filter((t) => t.id !== id && !t.completedAt && t.day >= task.day)
      .toArray()
    for (const t of later) {
      // One that was moved by hand stays where it was put.
      const gone = t.day >= now && originDay(t) === t.day && !isOnWeekday(next.weekdays, t.day)
      if (gone) await db.tasks.delete(t.id)
      else await db.tasks.update(t.id, shared)
    }
    await db.tasks.update(id, { ...shared, day })
  })
}

/** Ends the rule and removes its open tasks from today on. Returns a function that brings both back. */
export function stopRepeat(repeatId: string): Promise<() => Promise<void>> {
  return db.transaction('rw', db.tasks, db.taskRepeats, async () => {
    const from = today()
    const removed = await db.tasks
      .where('repeatId')
      .equals(repeatId)
      .filter((t) => !t.completedAt && t.day >= from)
      .toArray()
    await db.tasks.bulkDelete(removed.map((t) => t.id))
    await db.taskRepeats.update(repeatId, { endDay: addDays(from, -1) })
    return () =>
      db.transaction('rw', db.tasks, db.taskRepeats, async () => {
        await db.taskRepeats.update(repeatId, { endDay: null })
        await db.tasks.bulkPut(removed)
      })
  })
}
