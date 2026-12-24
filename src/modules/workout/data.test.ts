import { expect, it, vi } from 'vitest'
import { db, type SessionSet, type WorkoutSession } from '@/shared/db'
import { listEvents } from '@/shared/gamification'
import {
  addSet,
  countDone,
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
  parseRir,
  previousSets,
  removeLastSet,
  reopenWorkout,
  savePlan,
  startWorkout,
  toInput,
  updateSet,
  type PlanDraft,
} from './data'

const set = (reps: number | null, load: number | null, done = true): SessionSet => ({ reps, load, rir: null, done })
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
    exercises: [{ exerciseId: 'bench', name: 'Supino', restSeconds: null, sets }],
    ...over,
  })

async function start(planId = 'A') {
  const started = await startWorkout(planId)
  return started!.session
}
const ref = (id: string, name: string) => ({ id, name })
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
  expect(formatSets([set(10, 40)])).toBe('1 × 10 com 40 kg')
  expect(formatSets([])).toBe('')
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
  expect((await previousSets([ref('bench', 'Supino'), ref('unknown', 'Remo')], current.startedAt)).get('bench')).toEqual([set(10, 40)])
  expect((await previousSets([ref('bench', 'Supino')])).get('bench')).toEqual([set(6, 6)])
})

it('keeps a single workout in progress', async () => {
  await savePlan(draft())
  await savePlan(draft({ id: 'B', name: 'Treino B' }))
  const [a, again] = await Promise.all([startWorkout('A'), startWorkout('A')])
  expect(again!.session.id).toBe(a!.session.id)
  expect([a!.isNew, again!.isNew]).toEqual([true, false])
  // Opened by mistake, with nothing done: it does not get in the way of another plan.
  const b = (await startWorkout('B'))!
  expect(b).toMatchObject({ isNew: true, session: { planId: 'B' } })
  expect(await listSessions()).toHaveLength(1)
  await updateSet(b.session.id, 'bench', 0, { done: true })
  expect(await startWorkout('A')).toMatchObject({ isNew: false, session: { planId: 'B' } })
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
  if (undo) await undo()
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
  const undo = (await deleteSession(first.id))!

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

  const undo = (await deleteSession(id))!
  expect([await getSession(id), await listEvents()]).toEqual([null, []])
  expect(await undo()).toBe(true)
  expect([await getSession(id), await listEvents()]).toEqual([session, events])
})

it('keeps the history when the plan is deleted, and restores the plan', async () => {
  await savePlan(draft())
  const plan = await getPlan('A')
  await addPast('s', '2026-01-01', [set(10, 40)])
  const undo = (await deletePlan('A'))!
  expect(await getPlan('A')).toBeNull()
  expect(await startWorkout('A')).toBeNull()
  expect(await getSession('s')).toMatchObject({ planName: 'Treino A' })
  await undo()
  expect(await getPlan('A')).toEqual(plan)
})

it('says each load once when describing sets', () => {
  expect(formatSets([set(10, 25), set(10, 25), set(8, 25)])).toBe('10, 10 e 8 com 25 kg')
  expect(formatSets([set(10, 40), set(10, 40), set(8, 42.5)])).toBe('2 × 10 com 40 kg, 8 com 42,5 kg')
  expect(formatSets([set(10, 40), set(8, 45), set(10, 40)])).toBe('10 com 40 kg, 8 com 45 kg, 10 com 40 kg')
  expect(formatSets([set(12, null), set(10, null)])).toBe('12 e 10')
  expect(formatSets([set(10, 40), set(null, 40), set(null, null)])).toBe('10 com 40 kg, 40 kg, sem valores')
})

it('finds the last time of the same exercise in another plan, by its name', async () => {
  const other = (id: string, day: string, name: string, sets: SessionSet[]) =>
    addPast(id, day, [], { planId: 'B', exercises: [{ exerciseId: 'other', name, restSeconds: null, sets }] })
  await addPast('old', '2026-01-01', [set(10, 40)])
  await other('renamed-later', '2026-01-02', 'Remo', [set(10, 45)])
  await other('newer', '2026-01-03', ' SUPÍNO ', [set(10, 50)])
  expect((await previousSets([ref('bench', 'Supino')])).get('bench')).toEqual([set(10, 50)])
  // The latest name of the other id also counts for its earlier workouts, as in the history.
  expect((await previousSets([ref('new', 'Supino')], '2026-01-03T00:00:00.000Z')).get('new')).toEqual([set(10, 40)])

  // Both in the same workout: the id wins over the name.
  await addPast('both', '2026-01-04', [], {
    exercises: [
      { exerciseId: 'other', name: 'Supino', restSeconds: null, sets: [set(5, 5)] },
      { exerciseId: 'bench', name: 'Supino', restSeconds: null, sets: [set(6, 6)] },
    ],
  })
  expect((await previousSets([ref('bench', 'Supino')])).get('bench')).toEqual([set(6, 6)])

  await savePlan(draft({ id: 'C', exercises: [{ ...bench, id: 'c', sets: '1' }] }))
  expect(await setsOf((await start('C')).id)).toEqual([set(5, 5, false)])
})

it('reads only the latest of many workouts, and still finds an old one', async () => {
  const instant = (n: number) => new Date(Date.UTC(2020, 0, 1, n)).toISOString()
  const many = Array.from({ length: 1000 }, (_, n): WorkoutSession => ({
    id: `s${n}`,
    planId: 'A',
    planName: 'Treino A',
    day: '2020-01-01',
    startedAt: instant(n),
    finishedAt: instant(n),
    exercises: [{ exerciseId: n === 0 ? 'rare' : 'bench', name: n === 0 ? 'Remo' : 'Supino', restSeconds: null, sets: [set(10, n)] }],
  }))
  await db.workoutSessions.bulkAdd(many)
  let read = 0
  const count = (session: WorkoutSession) => {
    read++
    return session
  }
  db.workoutSessions.hook('reading', count)
  try {
    expect((await previousSets([ref('bench', 'Supino')])).get('bench')).toEqual([set(10, 999)])
    expect(read).toBeLessThan(100)
    expect((await previousSets([ref('rare', 'Remo')])).get('rare')).toEqual([set(10, 0)])
  } finally {
    db.workoutSessions.hook('reading').unsubscribe(count)
  }
})

it('never leaves a finished workout without a done set', async () => {
  await addPast('s', '2026-01-01', [set(10, 40), set(8, 45)])
  const both = await Promise.all([0, 1].map((i) => updateSet('s', 'bench', i, { done: false })))
  expect(both).toEqual([true, false])
  expect(await setsOf('s')).toEqual([set(10, 40, false), set(8, 45)])
  expect(await removeLastSet('s', 'bench')).toBe(false)
  expect(await setsOf('s')).toHaveLength(2)
  expect(await updateSet('s', 'bench', 1, { load: 50 })).toBe(true)

  await db.workoutSessions.update('s', { finishedAt: null })
  expect(await updateSet('s', 'bench', 1, { done: false })).toBe(true)
})

it('puts removed sets back in order, whichever undo comes first', async () => {
  for (const olderFirst of [true, false]) {
    const id = `order-${olderFirst}`
    await addPast(id, '2025-01-01', [set(10, 10), set(10, 20), set(10, 30)])
    const older = await removeLastSet(id, 'bench')
    const newer = await removeLastSet(id, 'bench')
    if (!older || !newer) throw new Error('refused')
    for (const undo of olderFirst ? [older, newer] : [newer, older]) await undo()
    expect((await setsOf(id)).map((s) => s.load)).toEqual([10, 20, 30])
  }
})

it('does not give the loads of an exercise to the one that took its place', async () => {
  await savePlan(draft({ exercises: [{ ...bench, name: 'Leg press 45°' }] }))
  const idAfter = async (name: string, picked?: boolean) => {
    await savePlan(draft({ exercises: [{ ...bench, name, picked }] }))
    const id = (await getPlan('A'))!.exercises[0]!.id
    await savePlan(draft({ exercises: [{ ...bench, name: 'Leg press 45°' }] }))
    return id
  }
  expect(await idAfter('Cadeira extensora', true)).not.toBe('bench')
  // The whole name typed by hand, with nothing left to choose.
  expect(await idAfter('Agachamento livre')).not.toBe('bench')
  // A spelling corrected by hand and a more complete name are the same exercise.
  expect(await idAfter('Leg pres')).toBe('bench')
  expect(await idAfter('Leg press', true)).toBe('bench')
})

it('offers one undo for a second tap on delete', async () => {
  await savePlan({ id: 'A', name: 'Treino A', exercises: [{ id: 'e', name: 'Supino', sets: '1', reps: '10', load: '' }] })
  const { session } = (await startWorkout('A'))!
  for (const remove of [() => deleteSession(session.id), () => deletePlan('A')]) {
    expect(await remove()).not.toBeNull()
    expect(await remove()).toBeNull()
  }
})

it('repeats an exercise done without load, and counts a set added to a finished workout', async () => {
  await savePlan({ id: 'B', name: 'Treino B', exercises: [{ id: 'bar', name: 'Barra fixa', sets: '1', reps: '8', load: '15' }] })
  const { session } = (await startWorkout('B'))!
  expect(session.exercises[0]!.sets[0]!.load).toBe(15)
  await updateSet(session.id, 'bar', 0, { load: null, done: true })
  await finishWorkout(session.id)
  await addSet(session.id, 'bar')
  expect(countDone((await getSession(session.id))!)).toBe(2)
  expect((await startWorkout('B'))!.session.exercises[0]!.sets).toEqual([{ reps: 8, load: null, rir: null, done: false }])
})

it('says the repetitions in reserve only when noted', () => {
  const withRir = (...rirs: (number | null)[]) => formatSets(rirs.map((rir) => ({ ...set(10, 40), rir })))
  expect(withRir(null, null)).toBe('2 × 10 com 40 kg')
  expect(withRir(2, 2)).toBe('2 × 10 com 40 kg (RIR 2)')
  expect(withRir(3, null, 0)).toBe('3 × 10 com 40 kg (RIR 3, – e 0)')
  expect([parseRir(''), parseRir('0'), parseRir('10'), parseRir('11'), parseRir('x')]).toEqual([null, 0, 10, undefined, undefined])
})

it('takes the rest of each exercise from the plan, and starts every set without reserve', async () => {
  const exercise = { name: 'Supino', sets: '1', reps: '10', load: '40' }
  await savePlan({ id: 'R', name: 'R', exercises: [{ ...exercise, id: 'a', rest: '90' }, { ...exercise, id: 'b', name: 'Remada' }] })
  const { session } = (await startWorkout('R'))!
  expect(session.exercises.map((e) => e.restSeconds)).toEqual([90, null])
  await updateSet(session.id, 'a', 0, { rir: 2, done: true })
  await addSet(session.id, 'a')
  const saved = (await getSession(session.id))!
  expect(saved.exercises[0]!.sets.map((s) => s.rir)).toEqual([2, null])
  await finishWorkout(session.id)
  expect((await startWorkout('R'))!.session.exercises[0]!.sets[0]!.rir).toBeNull()
})

it('moves an untouched workout to the day its first set is done, but not one already begun', async () => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 20, 22) })
  await savePlan(draft())
  const { id } = await start()
  const mark = (index: number) => updateSet(id, 'bench', index, { done: true })
  vi.setSystemTime(new Date(2026, 11, 23, 23, 50))
  // Changing the load is not training yet.
  await updateSet(id, 'bench', 0, { load: 42 })
  expect((await getSession(id))!.day).toBe('2026-12-20')
  await mark(0)
  expect(await getSession(id)).toMatchObject({ day: '2026-12-23', startedAt: new Date(2026, 11, 23, 23, 50).toISOString() })
  vi.setSystemTime(new Date(2026, 11, 24, 0, 5))
  await mark(1)
  expect((await getSession(id))!.day).toBe('2026-12-23')
  vi.useRealTimers()
})

it('gives the XP of a workout finished late to the day trained', async () => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 22, 23, 50) })
  await savePlan(draft())
  const { id } = await start()
  await updateSet(id, 'bench', 0, { done: true })
  vi.setSystemTime(new Date(2026, 11, 23, 0, 20))
  await finishWorkout(id)
  expect((await listEvents()).map((e) => e.day)).toEqual(['2026-12-22'])
  vi.useRealTimers()
})
