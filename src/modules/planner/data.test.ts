import { afterEach, expect, it, vi } from 'vitest'
import { db, type Task } from '@/shared/db'
import { listEvents } from '@/shared/gamification'
import { addTask, deleteTask, addRepeat, createOccurrences, listOverdue, listTasks, listUpcoming, moveTasks, setTaskDone, sortTasks, updateTask } from './data'

const DAY = '2026-12-22'
const titles = (tasks: Task[]) => tasks.map((t) => t.title)
afterEach(() => vi.useRealTimers())

it('orders open tasks by time, then creation, with completed ones last', () => {
  const task = (title: string, time: string | null, minute: number, completedMinute?: number): Task => ({
    id: title,
    title,
    repeatId: null, goalId: null,
    day: DAY,
    time,
    createdAt: `2026-12-22T10:0${minute}:00.000Z`,
    completedAt: completedMinute === undefined ? null : `2026-12-22T12:0${completedMinute}:00.000Z`,
  })
  const input = [
    task('done first', '07:00', 0, 1),
    task('untimed late', null, 5),
    task('at 18', '18:00', 1),
    task('untimed early', null, 2),
    task('done last', null, 0, 2),
    task('at 9', '09:00', 3),
  ]
  expect(titles(sortTasks(input))).toEqual(['at 9', 'at 18', 'untimed early', 'untimed late', 'done last', 'done first'])
  expect(input[0]!.title).toBe('done first')
})

it('trims the title and rejects invalid fields', async () => {
  const task = await addTask({ title: '  Pagar conta ', day: DAY, time: '' })
  expect(task).toMatchObject({ title: 'Pagar conta', time: null })
  await expect(addTask({ title: '   ', day: DAY })).rejects.toThrow()
  await expect(addTask({ title: 'a', day: '2026-02-30' })).rejects.toThrow()
  await expect(addTask({ title: 'a', day: DAY, time: '25:00' })).rejects.toThrow()
  await expect(updateTask(task.id, { title: ' ', day: DAY })).rejects.toThrow()
  expect(await listTasks(DAY)).toEqual([task])
})

it('updates title, time and day', async () => {
  const { id } = await addTask({ title: 'a', day: DAY })
  await updateTask(id, { title: ' b ', day: '2026-12-25', time: '08:30' })
  expect(await listTasks(DAY)).toEqual([])
  expect((await listTasks('2026-12-25'))[0]).toMatchObject({ id, title: 'b', time: '08:30' })
})

it('gives XP once for completing and removes it when reopened', async () => {
  const { id } = await addTask({ title: 'a', day: DAY })
  await Promise.all([setTaskDone(id, true), setTaskDone(id, true)])
  expect(await listEvents()).toMatchObject([{ action: 'planner.complete', recordId: id }])
  expect((await listTasks(DAY))[0]!.completedAt).not.toBeNull()
  await setTaskDone(id, false)
  expect(await listEvents()).toEqual([])
  expect((await listTasks(DAY))[0]!.completedAt).toBeNull()
})

it('lists only open tasks from earlier days as overdue', async () => {
  await addTask({ title: 'old', day: '2026-12-01' })
  await setTaskDone((await addTask({ title: 'old done', day: '2026-12-01' })).id, true)
  await addTask({ title: 'today', day: DAY })
  await addTask({ title: 'future', day: '2026-12-23' })
  expect(titles(await listOverdue(DAY))).toEqual(['old'])
})

it('moves tasks and puts each back on its own day', async () => {
  const a = await addTask({ title: 'a', day: '2026-12-01' })
  const b = await addTask({ title: 'b', day: '2026-12-02' })
  const undo = await moveTasks([a.id, b.id], DAY)
  expect(await listTasks(DAY)).toHaveLength(2)
  await updateTask(a.id, { ...a, title: 'edited', day: DAY })
  await undo()
  expect(titles(await listTasks('2026-12-01'))).toEqual(['edited'])
  expect(titles(await listTasks('2026-12-02'))).toEqual(['b'])
})

it('deletes a task with its XP and restores both as they were', async () => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 20, 9) })
  const { id } = await addTask({ title: 'a', day: DAY })
  await setTaskDone(id, true)
  const before = [await db.tasks.toArray(), await listEvents()]
  vi.setSystemTime(new Date(2026, 11, 22, 9))
  const undo = (await deleteTask(id))!
  expect([await db.tasks.toArray(), await listEvents()]).toEqual([[], []])
  await undo()
  expect([await db.tasks.toArray(), await listEvents()]).toEqual(before)
})

it('undoing a reopened task keeps the day of its XP', async () => {
  const { id } = await addTask({ title: 'a', day: DAY })
  await setTaskDone(id, true)
  await db.xpEvents.toCollection().modify({ day: DAY })
  const [events, tasks] = [await listEvents(), await listTasks(DAY)]
  const undo = await setTaskDone(id, false)
  // Checked again by hand before noticing the undo.
  await setTaskDone(id, true)
  await undo!()
  expect(await listEvents()).toEqual(events)
  expect(await listTasks(DAY)).toEqual(tasks)
})

it('offers one undo for a second tap on delete', async () => {
  const { id } = await addTask({ title: 'Uma vez', time: '', day: '2026-01-10' })
  expect(await deleteTask(id)).not.toBeNull()
  expect(await deleteTask(id)).toBeNull()
})

it('lists what was left for later by day and time, without what repeats by itself', async () => {
  vi.useFakeTimers({ now: new Date(2026, 11, 22, 9), toFake: ['Date'] })
  await addTask({ title: 'today', day: DAY })
  await addTask({ title: 'far', day: '2027-01-15' })
  await addTask({ title: 'untimed', day: '2026-12-23' })
  await addTask({ title: 'timed', day: '2026-12-23', time: '15:00' })
  await setTaskDone((await addTask({ title: 'done', day: '2026-12-23' })).id, true)
  await addRepeat({ title: 'repeats', day: DAY }, [0, 1, 2, 3, 4, 5, 6])
  await createOccurrences(DAY)
  await createOccurrences('2026-12-23')
  expect(titles(await listUpcoming(DAY))).toEqual(['timed', 'untimed', 'far'])
  // Moved by hand, it no longer comes by itself.
  const mine = (await listTasks(DAY)).find((t) => t.title === 'repeats')!
  await moveTasks([mine.id], '2026-12-30')
  expect(titles(await listUpcoming(DAY))).toEqual(['timed', 'untimed', 'repeats', 'far'])
})
