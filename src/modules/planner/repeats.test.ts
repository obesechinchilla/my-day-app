import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { db, type Task, type TaskRepeat } from '@/shared/db'
import { listEvents } from '@/shared/gamification'
import { addDays } from '@/shared/lib/dates'
import {
  addRepeat,
  addTask,
  createOccurrences,
  deleteTask,
  getDayPlan,
  hasTwinOn,
  listOverdue,
  listTasks,
  moveTasks,
  setTaskDone,
  startRepeating,
  stopRepeat,
  updateFromTask,
  updateTask,
} from './data'
import { EVERY_DAY, firstDay, occursOn, repeatText, startText, WORK_DAYS } from './repeats'

// A Tuesday.
const TODAY = '2026-12-22'
const day = (n: number) => addDays(TODAY, n)
const at = (d: string, n = 9) => vi.setSystemTime(new Date(`${d}T${String(n).padStart(2, '0')}:00:00`))
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  at(TODAY)
})
afterEach(() => vi.useRealTimers())

const titles = async (d: string) => (await listTasks(d)).map((t) => t.title)
const snapshot = async () => [await db.tasks.toArray(), await db.taskRepeats.toArray(), await listEvents()]
/** Creates a rule and its occurrences for the next `days` days. */
async function repeating(weekdays = EVERY_DAY, days = 1, time = '') {
  const repeat = await addRepeat({ title: 'Ler', day: TODAY, time }, weekdays)
  for (let i = 0; i < days; i++) await createOccurrences(day(i))
  return { repeat, id: (n: number) => `${repeat.id}:${day(n)}` }
}

it('knows on which days a rule occurs', () => {
  const rule: TaskRepeat = {
    id: 'r',
    title: 'a',
    time: null,
    weekdays: [0, 5],
    startDay: '2026-12-25',
    endDay: '2027-01-10',
    goalId: null, skippedDays: ['2027-01-01'],
    createdAt: '2026-12-22T12:00:00.000Z',
  }
  const found: string[] = []
  for (let d = '2026-12-14'; d < '2027-02-01'; d = addDays(d, 1)) if (occursOn(rule, d)) found.push(d)
  expect(found).toEqual(['2026-12-25', '2026-12-27', '2027-01-03', '2027-01-08', '2027-01-10'])
  expect(occursOn({ ...rule, endDay: null }, '2028-02-27')).toBe(true)
})

it('finds the first day and describes the rule', () => {
  expect(firstDay([1], '2026-12-29')).toBe('2027-01-04')
  expect(firstDay([2], TODAY)).toBe(TODAY)
  expect(repeatText([5, 1, 3])).toBe('repete seg., qua. e sex.')
  expect(repeatText([0])).toBe('repete dom.')
  expect(repeatText(EVERY_DAY)).toBe('repete todo dia')
  expect(repeatText(WORK_DAYS)).toBe('repete nos dias úteis')
  expect(startText([1, 3], day(1), TODAY)).toBe('Repete seg. e qua., a partir de amanhã')
})

it('creates each occurrence once, even when asked twice at the same time', async () => {
  const { repeat, id } = await repeating([2], 0, '08:00')
  expect(await getDayPlan(TODAY)).toMatchObject({ tasks: [], incomplete: true })
  await Promise.all([createOccurrences(TODAY), createOccurrences(TODAY)])
  await createOccurrences(TODAY)
  const plan = await getDayPlan(TODAY)
  expect(plan).toMatchObject({ incomplete: false, tasks: [{ id: id(0), title: 'Ler', time: '08:00', repeatId: repeat.id }] })
  await createOccurrences(day(1))
  expect(await titles(day(1))).toEqual([])
})

it('rejects invalid rules', async () => {
  await expect(addRepeat({ title: 'a', day: TODAY }, [])).rejects.toThrow()
  await expect(addRepeat({ title: 'a', day: TODAY }, [7])).rejects.toThrow()
  await expect(addRepeat({ title: ' ', day: TODAY }, [1])).rejects.toThrow()
})

it('has the repeating tasks of a past day looked at late, and never lists them as overdue', async () => {
  await repeating()
  await addTask({ title: 'Única', day: TODAY })
  at(day(5))
  expect((await getDayPlan(day(2))).incomplete).toBe(true)
  expect((await getDayPlan(day(-1))).incomplete).toBe(false)
  await createOccurrences(day(2))
  await createOccurrences(day(5))
  expect((await db.tasks.toArray()).filter((t) => t.repeatId).map((t) => t.day)).toEqual([TODAY, day(2), day(5)])
  expect((await listOverdue(day(5))).map((t) => t.title)).toEqual(['Única'])
  expect(await titles(TODAY)).toContain('Ler')
})

it('moves one occurrence without duplicating it or replacing the one of the other day', async () => {
  const { id } = await repeating()
  const undo = await moveTasks([id(0)], day(1))
  await createOccurrences(TODAY)
  await createOccurrences(day(1))
  expect(await titles(TODAY)).toEqual([])
  expect((await listTasks(day(1))).map((t) => t.id).sort()).toEqual([id(0), id(1)])
  await undo()
  expect((await listTasks(TODAY)).map((t) => t.id)).toEqual([id(0)])
})

it('deletes only one day, with its XP, and restores everything', async () => {
  const { id } = await repeating(EVERY_DAY, 2)
  await setTaskDone(id(0), true)
  const before = await snapshot()
  const undo = (await deleteTask(id(0)))!
  await createOccurrences(TODAY)
  expect(await titles(TODAY)).toEqual([])
  expect(await titles(day(1))).toEqual(['Ler'])
  expect(await listEvents()).toEqual([])
  await undo()
  await createOccurrences(TODAY)
  expect(await snapshot()).toEqual(before)
})

it('skips the original day when a moved occurrence is deleted', async () => {
  const { id } = await repeating()
  await moveTasks([id(0)], day(1))
  await deleteTask(id(0))
  await createOccurrences(TODAY)
  await createOccurrences(day(1))
  expect(await titles(TODAY)).toEqual([])
  expect((await listTasks(day(1))).map((t) => t.id)).toEqual([id(1)])
})

it('stops from today on, keeping completed and past ones, with undo', async () => {
  const { repeat, id } = await repeating(EVERY_DAY, 4)
  at(day(1))
  await setTaskDone(id(2), true)
  const before = await snapshot()
  const undo = await stopRepeat(repeat.id)
  for (let i = 1; i < 6; i++) await createOccurrences(day(i))
  expect((await db.tasks.toArray()).map((t) => t.id)).toEqual([id(0), id(2)])
  expect((await getDayPlan(day(2))).repeats.size).toBe(0)
  expect(await listEvents()).toHaveLength(1)
  await undo()
  expect(await snapshot()).toEqual(before)
})

it('edits only one day', async () => {
  const { id } = await repeating(EVERY_DAY, 2)
  await updateTask(id(0), { title: 'Ler muito', day: TODAY })
  await createOccurrences(day(2))
  expect([await titles(TODAY), await titles(day(1)), await titles(day(2))]).toEqual([['Ler muito'], ['Ler'], ['Ler']])
})

it('edits this and the next ones, keeping completed and earlier days', async () => {
  const { id } = await repeating(EVERY_DAY, 1)
  for (const i of [3, 4, 5]) await createOccurrences(day(i))
  await setTaskDone(id(4), true)
  await updateFromTask(id(3), { title: 'Estudar', day: day(3), time: '10:00' }, EVERY_DAY)
  for (let i = 0; i < 7; i++) await createOccurrences(day(i))
  const all = await Promise.all([0, 1, 2, 3, 4, 5, 6].map((i) => titles(day(i))))
  expect(all.flat()).toEqual(['Ler', 'Ler', 'Ler', 'Estudar', 'Ler', 'Estudar', 'Estudar'])
  expect((await listTasks(day(6)))[0]!.time).toBe('10:00')
})

it('changes the weekdays from a day on', async () => {
  // Tuesday to Friday exist; the change starts on Thursday.
  const { id } = await repeating([2, 4, 5], 4)
  await updateFromTask(id(2), { title: 'Ler', day: day(2) }, [1, 3])
  for (let i = 0; i < 9; i++) await createOccurrences(day(i))
  const days = (await db.tasks.toArray()).map((t: Task) => t.day).sort()
  // Tomorrow (Wednesday) is before the change; Thursday is the edited one; then Monday and Wednesday.
  expect(days).toEqual([TODAY, day(2), day(6), day(8)])
})

it('moves only the edited one when the day changes together with the rule', async () => {
  const { id } = await repeating(EVERY_DAY, 2)
  await updateFromTask(id(0), { title: 'Novo', day: day(1) }, EVERY_DAY)
  await createOccurrences(TODAY)
  expect(await titles(TODAY)).toEqual([])
  expect(await titles(day(1))).toEqual(['Novo', 'Novo'])
})

it('turns a completed single task into a repeating one without new XP or a duplicate', async () => {
  const { id } = await addTask({ title: 'Regar', day: TODAY })
  await setTaskDone(id, true)
  await startRepeating(id, { title: 'Regar', day: TODAY, time: '07:00' }, EVERY_DAY)
  await createOccurrences(TODAY)
  await createOccurrences(day(1))
  expect(await listTasks(TODAY)).toMatchObject([{ id, time: '07:00' }])
  expect(await titles(day(1))).toEqual(['Regar'])
  expect(await listEvents()).toHaveLength(1)
  await deleteTask(id)
  await createOccurrences(TODAY)
  expect(await titles(TODAY)).toEqual([])
})

it('gives XP only for completing, once per occurrence', async () => {
  const { id } = await repeating(EVERY_DAY, 2)
  expect(await listEvents()).toEqual([])
  await setTaskDone(id(0), true)
  await createOccurrences(TODAY)
  await setTaskDone(id(0), true)
  await setTaskDone(id(1), true)
  expect((await listEvents()).map((e) => e.recordId).sort()).toEqual([id(0), id(1)])
})

it('lists as overdue a moved occurrence and the task that started a rule', async () => {
  const { id } = await repeating([2])
  await moveTasks([id(0)], day(1))
  const first = await addTask({ title: 'Conta', day: TODAY })
  await startRepeating(first.id, { title: 'Conta', day: TODAY }, [2])
  at(day(2))
  expect((await listOverdue(day(2))).map((t) => t.title)).toEqual(['Conta', 'Ler'])
  await moveTasks([id(0)], day(2))
  expect((await listOverdue(day(2))).map((t) => t.title)).toEqual(['Conta'])
})

it('starts a single rule even when asked twice at once', async () => {
  const task = await addTask({ title: 'Ler', day: TODAY })
  const start = () => startRepeating(task.id, { title: 'Ler', day: TODAY }, EVERY_DAY)
  await Promise.all([start(), start()])
  await createOccurrences(day(1))
  expect(await db.taskRepeats.count()).toBe(1)
  expect(await titles(day(1))).toEqual(['Ler'])
  // A completed task stays when its rule ends, and can start another.
  await setTaskDone(task.id, true)
  await stopRepeat((await db.taskRepeats.toArray())[0]!.id)
  await start()
  expect(await db.taskRepeats.count()).toBe(2)
})

it('knows when a day already has the same repeating task', async () => {
  const { id } = await repeating([2, 3], 2)
  await moveTasks([id(0)], day(1))
  expect(await hasTwinOn(id(0), day(1))).toBe(true)
  expect(await hasTwinOn(id(0), TODAY)).toBe(false)
  expect(await hasTwinOn(id(0), day(2))).toBe(false)
  await moveTasks([id(1)], day(3))
  expect(await hasTwinOn(id(0), day(1))).toBe(false)
  const single = await addTask({ title: 'Outra', day: TODAY })
  expect(await hasTwinOn(single.id, day(1))).toBe(false)
})
