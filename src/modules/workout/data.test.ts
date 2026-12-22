import { expect, it } from 'vitest'
import { db, type SessionSet, type WorkoutSession } from '@/shared/db'
import { listEvents } from '@/shared/gamification'
import {
  addSet,
  deletePlan,
  deleteSession,
  finishWorkout,
  formatSets,
  getPlan,
  getSession,
  listPlans,
  listSessions,
  parseLoad,
  parseReps,
  previousSets,
  removeLastSet,
  reopenWorkout,
  savePlan,
  startWorkout,
  toInput,
  updateSet,
  type PlanDraft,
} from './data'

const set = (reps: number | null, load: number | null, done = true): SessionSet => ({ reps, load, done })
const bench = { id: 'bench', name: 'Supino', sets: '3', reps: '10', load: '40,5' }
const draft = (over: Partial<PlanDraft> = {}): PlanDraft => ({ id: 'A', name: ' Treino A ', exercises: [bench], ...over })

/** A finished workout on a past day, unless told otherwise. */
const addPast = (id: string, day: string, sets: SessionSet[], over: Partial<WorkoutSession> = {}) =>
  db.workoutSessions.add({
    id,
    planId: 'A',
    planName: 'Treino A',
    day,
    startedAt: `${day}T10:00:00.000Z`,
    finishedAt: `${day}T11:00:00.000Z`,
    exercises: [{ exerciseId: 'bench', name: 'Supino', sets }],
    ...over,
  })

async function start(planId = 'A') {
  const started = await startWorkout(planId)
  return started!.session
}
const setsOf = async (id: string) => (await getSession(id))!.exercises[0]!.sets

it('saves a plan with clean values and keeps its creation date', async () => {
  expect(await savePlan(draft())).toBeNull()
  const plan = (await getPlan('A'))!
  expect(plan).toMatchObject({ name: 'Treino A', exercises: [{ id: 'bench', sets: 3, reps: 10, load: 40.5 }] })
  await savePlan(draft({ name: 'B', exercises: [{ ...bench, load: '' }] }))
  expect(await listPlans()).toMatchObject([{ name: 'B', createdAt: plan.createdAt, exercises: [{ load: null }] }])
})

it('says what is wrong with a plan and does not save it', async () => {
  const errors = await savePlan(draft({ name: ' ', exercises: [{ id: 'x', name: '', sets: '0', reps: 'a', load: '-1' }] }))
  expect(errors?.name).toBeTruthy()
  expect(Object.keys(errors!.exercises.x!)).toEqual(['name', 'sets', 'reps', 'load'])
  expect((await savePlan(draft({ exercises: [{ ...bench, sets: '21' }] })))?.exercises.bench?.sets).toBeTruthy()
  expect((await savePlan(draft({ exercises: [] })))?.list).toBeTruthy()
  expect(await listPlans()).toEqual([])
})

it('reads and writes numbers as typed in Brazil', () => {
  expect([parseLoad('62,5'), parseLoad(''), parseLoad('x'), parseLoad('10000')]).toEqual([62.5, null, undefined, undefined])
  expect([parseReps('12'), parseReps(' '), parseReps('1,5')]).toEqual([12, null, undefined])
  expect(parseLoad(toInput(1000))).toBe(1000)
  expect(toInput(62.5)).toBe('62,5')
})

it('describes sets', () => {
  expect(formatSets([set(10, 40), set(10, 40), set(10, 40)])).toBe('3 × 10 com 40 kg')
  expect(formatSets([set(12, null), set(12, null)])).toBe('2 × 12')
  expect(formatSets([set(10, 40), set(8, 42.5)])).toBe('10 com 40 kg, 8 com 42,5 kg')
  expect(formatSets([set(null, 40)])).toBe('1 série com 40 kg')
})

it('starts with the plan values the first time', async () => {
  await savePlan(draft())
  const session = await start()
  expect(session).toMatchObject({ planId: 'A', planName: 'Treino A', finishedAt: null })
  expect(await setsOf(session.id)).toEqual(Array(3).fill(set(10, 40.5, false)))
})

it('starts with the values last used, set by set, even in another plan', async () => {
  await savePlan(draft())
  await addPast('old', '2026-01-01', [set(5, 5)])
  await addPast('last', '2026-01-02', [set(10, 42), set(8, null), set(1, 1, false)], { planId: 'other' })
  expect(await setsOf((await start()).id)).toEqual([set(10, 42, false), set(8, 40.5, false), set(8, 40.5, false)])
})

it('finds the previous performance only in earlier finished workouts with done sets', async () => {
  await addPast('good', '2026-01-01', [set(10, 40)])
  await addPast('nothing-done', '2026-01-02', [set(9, 9, false)])
  await addPast('unfinished', '2026-01-03', [set(8, 8)], { finishedAt: null })
  await addPast('current', '2026-01-04', [set(7, 7)])
  await addPast('later', '2026-01-05', [set(6, 6)])
  const current = (await getSession('current'))!
  expect((await previousSets(['bench', 'unknown'], current.startedAt)).get('bench')).toEqual([set(10, 40)])
  expect((await previousSets(['bench'])).get('bench')).toEqual([set(6, 6)])
})

it('keeps a single workout in progress', async () => {
  await savePlan(draft())
  await savePlan(draft({ id: 'B', name: 'Treino B' }))
  const [a, b] = await Promise.all([startWorkout('A'), startWorkout('B')])
  expect(b!.session.id).toBe(a!.session.id)
  expect([a!.isNew, b!.isNew]).toEqual([true, false])
  expect(await listSessions()).toHaveLength(1)
})

it('does not lose concurrent changes to sets', async () => {
  await savePlan(draft())
  const { id } = await start()
  await Promise.all([
    updateSet(id, 'bench', 0, { load: 50 }),
    updateSet(id, 'bench', 0, { reps: 6 }),
    updateSet(id, 'bench', 1, { done: true }),
    updateSet(id, 'bench', 0, { done: true }),
    addSet(id, 'bench'),
  ])
  expect(await setsOf(id)).toEqual([set(6, 50), set(10, 40.5), set(10, 40.5, false), set(10, 40.5, false)])
})

it('ignores invalid values and sets that do not exist', async () => {
  await savePlan(draft())
  const { id } = await start()
  const before = await setsOf(id)
  await updateSet(id, 'bench', 0, { load: Number.NaN })
  await updateSet(id, 'bench', 0, { reps: -1 })
  await updateSet(id, 'bench', 9, { done: true })
  expect(await setsOf(id)).toEqual(before)
})

it('removes the last set with undo and keeps at least one', async () => {
  await addPast('s', '2026-01-01', [set(10, 40), set(8, 45)])
  const undo = await removeLastSet('s', 'bench')
  await removeLastSet('s', 'bench')
  expect(await setsOf('s')).toEqual([set(10, 40)])
  await undo()
  expect(await setsOf('s')).toEqual([set(10, 40), set(8, 45)])
})

it('finishes only with a done set, scores once and reopens', async () => {
  await savePlan(draft())
  const { id } = await start()
  expect(await finishWorkout(id)).toBe(false)
  expect(await listEvents()).toEqual([])

  await updateSet(id, 'bench', 0, { done: true })
  expect(await finishWorkout(id)).toBe(true)
  const { finishedAt } = (await getSession(id))!
  expect(finishedAt).not.toBeNull()
  await finishWorkout(id)
  expect((await getSession(id))!.finishedAt).toBe(finishedAt)
  expect(await listEvents()).toMatchObject([{ action: 'workout.log', recordId: id }])

  expect(await reopenWorkout(id)).toBe(true)
  expect(await getSession(id)).toMatchObject({ finishedAt: null, exercises: [{ sets: [{ done: true }, {}, {}] }] })
  expect(await listEvents()).toEqual([])
})

it('brings a workout back over an untouched one, never over one under way', async () => {
  await savePlan(draft())
  const first = await start()
  await updateSet(first.id, 'bench', 0, { done: true })
  const undo = await deleteSession(first.id)

  const second = await start()
  await updateSet(second.id, 'bench', 0, { done: true })
  expect(await undo()).toBe(false)
  expect((await listSessions()).map((s) => s.id)).toEqual([second.id])

  await updateSet(second.id, 'bench', 0, { done: false })
  expect(await undo()).toBe(true)
  expect((await listSessions()).map((s) => s.id)).toEqual([first.id])
})

it('deletes a finished workout and restores it with its XP', async () => {
  await savePlan(draft())
  const { id } = await start()
  await updateSet(id, 'bench', 0, { done: true })
  await finishWorkout(id)
  const [session, events] = [await getSession(id), await listEvents()]

  const undo = await deleteSession(id)
  expect([await getSession(id), await listEvents()]).toEqual([null, []])
  expect(await undo()).toBe(true)
  expect([await getSession(id), await listEvents()]).toEqual([session, events])
})

it('keeps the history when the plan is deleted, and restores the plan', async () => {
  await savePlan(draft())
  const plan = await getPlan('A')
  await addPast('s', '2026-01-01', [set(10, 40)])
  const undo = await deletePlan('A')
  expect(await getPlan('A')).toBeNull()
  expect(await startWorkout('A')).toBeNull()
  expect(await getSession('s')).toMatchObject({ planName: 'Treino A' })
  await undo()
  expect(await getPlan('A')).toEqual(plan)
})
