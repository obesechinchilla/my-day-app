import { expect, it } from 'vitest'
import { db } from '@/shared/db'
import { computeProgress, listEvents } from '@/shared/gamification'
import { addDays, today } from '@/shared/lib/dates'
import { addRepeat, addTask, createOccurrences, listTasks, setTaskDone, startRepeating, updateFromTask, updateTask } from './data'
import {
  addAdvance,
  addGoal,
  closeGoal,
  deleteAdvance,
  deleteGoal,
  focusGoal,
  getGoalView,
  lastAdvanceText,
  listGoals,
  parseCount,
  possibleParents,
  reopenGoal,
  updateGoal,
  type GoalFields,
} from './goals'
import { EVERY_DAY } from './repeats'

const DAY = today()
const fields = (name: string, more: Partial<GoalFields> = {}): GoalFields => ({
  name,
  horizon: 'short',
  targetDay: null,
  targetCount: null,
  parentId: null,
  ...more,
})
const advance = (text: string, amount = 1, day = DAY) => ({ text, amount, day })
const dump = async () => [await db.goals.toArray(), await db.goalAdvances.toArray(), await db.tasks.toArray(), await db.taskRepeats.toArray(), await listEvents()]

it('counts written advances and completed tasks, and follows a reopened task', async () => {
  const goal = await addGoal(fields(' Ler ', { targetCount: 20 }))
  expect(goal.name).toBe('Ler')
  await addAdvance(goal.id, advance('dois livros', 2, addDays(DAY, -1)))
  const task = await addTask({ title: 'Terminar um', day: DAY, goalId: goal.id })
  await addTask({ title: 'Sem meta', day: DAY })
  expect((await getGoalView(goal.id))!.total).toBe(2)
  await setTaskDone(task.id, true)
  expect(await getGoalView(goal.id)).toMatchObject({ total: 3, advances: [{ text: 'Terminar um', advance: null }, { text: 'dois livros' }] })
  // The task gives its own XP only.
  expect((await listEvents()).map((e) => e.action).sort()).toEqual(['planner.advance', 'planner.complete'])
  await setTaskDone(task.id, false)
  expect((await getGoalView(goal.id))!.total).toBe(2)
})

it('gives XP for four advances a day, takes it back when deleted, and none for the result', async () => {
  const goal = await addGoal(fields('Correr'))
  const xp = async () => computeProgress(await listEvents(), DAY)
  let last = ''
  for (let i = 0; i < 5; i++) last = (await addAdvance(goal.id, advance(`${i}`))).id
  expect((await xp()).totalXp).toBe(20)
  const before = await dump()
  const undo = await deleteAdvance(last)
  expect(await deleteAdvance(last)).toBeNull()
  await undo!()
  expect(await dump()).toEqual(before)

  const reopen = await closeGoal(goal.id, 'achieved')
  expect(await closeGoal(goal.id, 'achieved')).toBeNull()
  expect(await xp()).toMatchObject({ totalXp: 20, actionCount: { 'planner.achieve': 1 } })
  await reopen!()
  expect((await xp()).actionCount['planner.achieve']).toBeUndefined()
  await closeGoal(goal.id, 'setAside')
  expect((await xp()).actionCount['planner.achieve']).toBeUndefined()
  await reopenGoal(goal.id)
  expect(await getGoalView(goal.id)).toMatchObject({ goal: { status: 'active', closedAt: null }, total: 5 })
})

it('focuses at most three, and swaps one for another', async () => {
  const goals = []
  for (const name of 'abcd') goals.push(await addGoal(fields(name), true))
  const [a, , , d] = goals
  expect(goals.map((g) => g.focused)).toEqual([true, true, true, false])
  expect(await focusGoal(d!.id)).toBe(false)
  expect(await focusGoal(d!.id, a!.id)).toBe(true)
  const focused = async () => (await listGoals()).filter((v) => v.goal.focused).map((v) => v.goal.name).sort().join('')
  expect(await focused()).toBe('bcd')
  const undo = await closeGoal(d!.id, 'achieved')
  expect(await focused()).toBe('bc')
  await focusGoal(a!.id)
  // Its place was taken.
  await undo!()
  expect(await focused()).toBe('abc')
})

it('allows only one level of bigger goals', async () => {
  const big = await addGoal(fields('Inglês'))
  const part = await addGoal(fields('Módulo 1', { parentId: big.id }))
  const other = await addGoal(fields('Outra', { parentId: part.id }))
  expect([part.parentId, other.parentId]).toEqual([big.id, null])
  await updateGoal(big.id, fields('Inglês', { parentId: other.id }))
  const views = await listGoals()
  expect((await getGoalView(big.id))!.goal.parentId).toBeNull()
  expect((await getGoalView(part.id))!.parent).toMatchObject({ name: 'Inglês' })
  expect((await getGoalView(big.id))!.children.map((g) => g.name)).toEqual(['Módulo 1'])
  expect(possibleParents(views, big)).toEqual([])
  expect(possibleParents(views, part).map((g) => g.name).sort()).toEqual(['Inglês', 'Outra'])
  expect(possibleParents(views).map((g) => g.name).sort()).toEqual(['Inglês', 'Outra'])
})

it('deletes a goal with its advances, keeping tasks and parts, and undoes all of it', async () => {
  const goal = await addGoal(fields('Inglês'), true)
  await addGoal(fields('Módulo 1', { parentId: goal.id }))
  await addAdvance(goal.id, advance('aula'))
  await setTaskDone((await addTask({ title: 'Estudar', day: DAY, goalId: goal.id })).id, true)
  await addRepeat({ title: 'Ouvir', day: DAY, goalId: goal.id }, EVERY_DAY)
  await createOccurrences(DAY)
  const before = await dump()
  const undo = await deleteGoal(goal.id)
  expect((await listGoals()).map((v) => [v.goal.name, v.goal.parentId])).toEqual([['Módulo 1', null]])
  expect((await listTasks(DAY)).map((t) => t.goalId)).toEqual([null, null])
  expect((await listEvents()).map((e) => e.action)).toEqual(['planner.complete'])
  expect(await deleteGoal(goal.id)).toBeNull()
  await undo!()
  expect(await dump()).toEqual(before)
})

it('undoes a deletion without touching what was chosen since', async () => {
  const [a, b] = [await addGoal(fields('A')), await addGoal(fields('B'))]
  const kept = await addTask({ title: 'Fica', day: DAY, goalId: a.id })
  const moved = await addTask({ title: 'Muda', day: DAY, goalId: a.id })
  await addRepeat({ title: 'Todo dia', day: DAY, goalId: a.id }, EVERY_DAY)
  const part = await addGoal(fields('Parte', { parentId: a.id }))
  const grown = await addGoal(fields('Cresceu', { parentId: a.id }))
  const undo = await deleteGoal(a.id)
  await updateTask(moved.id, { title: 'Muda', day: DAY, goalId: b.id })
  await addGoal(fields('Neta', { parentId: grown.id }))
  const tomorrow = addDays(DAY, 1)
  await createOccurrences(tomorrow)
  expect((await listTasks(tomorrow))[0]!.goalId).toBeNull()
  await undo!()
  const goalOf = async (id: string) => (await db.tasks.get(id))!.goalId
  expect([await goalOf(kept.id), await goalOf(moved.id)]).toEqual([a.id, b.id])
  expect((await listTasks(tomorrow))[0]!.goalId).toBe(a.id)
  expect((await db.goals.get(part.id))!.parentId).toBe(a.id)
  expect((await db.goals.get(grown.id))!.parentId).toBeNull()
})

it('brings a part back alone when the bigger goal is gone or became a part', async () => {
  const [top, big] = [await addGoal(fields('Topo')), await addGoal(fields('Maior'))]
  const part = await addGoal(fields('Parte', { parentId: big.id }))
  const undo = await deleteGoal(part.id)
  await updateGoal(big.id, fields('Maior', { parentId: top.id }))
  await undo!()
  expect((await db.goals.get(part.id))!.parentId).toBeNull()
})

it('undoes a reopening, keeping the day it was closed', async () => {
  const goal = await addGoal(fields('A'))
  await closeGoal(goal.id, 'achieved')
  await db.goals.update(goal.id, { closedAt: '2026-01-05T12:00:00.000Z' })
  const before = await dump()
  const undo = await reopenGoal(goal.id)
  expect(await reopenGoal(goal.id)).toBeNull()
  expect(await listEvents()).toEqual([])
  await undo!()
  expect(await dump()).toEqual(before)
  await undo!()
  expect(await dump()).toEqual(before)
})

it('takes the goal to every repetition, and leaves it alone when not told', async () => {
  const goal = await addGoal(fields('Ler'))
  const task = await addTask({ title: 'Ler', day: DAY, goalId: goal.id })
  await updateTask(task.id, { title: 'Ler mais', day: DAY })
  expect((await db.tasks.get(task.id))!.goalId).toBe(goal.id)
  await startRepeating(task.id, { title: 'Ler mais', day: DAY }, EVERY_DAY)
  const tomorrow = addDays(DAY, 1)
  await createOccurrences(tomorrow)
  const [next] = await listTasks(tomorrow)
  expect(next!.goalId).toBe(goal.id)
  await updateFromTask(next!.id, { title: 'Ler', day: tomorrow, goalId: null }, EVERY_DAY)
  expect((await db.taskRepeats.toArray())[0]!.goalId).toBeNull()
  expect((await db.tasks.get(next!.id))!.goalId).toBeNull()
})

it('refuses what makes no sense', async () => {
  await expect(addGoal(fields(' '))).rejects.toThrow()
  await expect(addGoal(fields('x', { targetCount: 0 }))).rejects.toThrow()
  await expect(addAdvance('gone', advance('x'))).rejects.toThrow()
  const { id } = await addGoal(fields('x'))
  await expect(addAdvance(id, advance(' '))).rejects.toThrow()
  await expect(addAdvance(id, advance('x', 1, addDays(DAY, 1)))).rejects.toThrow()
  expect(await listEvents()).toEqual([])
  expect(['2', '1,5', '0', '0,001', '', 'x'].map(parseCount)).toEqual([2, 1.5, null, null, null, null])
})

it('says when the last advance was', () => {
  const said = [null, DAY, addDays(DAY, -1), addDays(DAY, -3)].map((day) => lastAdvanceText(day, DAY))
  expect(said).toEqual(['Nenhum avanço ainda', 'Último avanço hoje', 'Último avanço ontem', 'Último avanço há 3 dias'])
})
