import { db, getSetting, setSetting } from '@/shared/db'
import type { PlanExercise, SessionExercise, SessionSet, WorkoutPlan, WorkoutSession } from '@/shared/db'
import { recordAction, removeRecordEvents, restoreEvents, undoAction } from '@/shared/gamification'
import { nowIso, today, type Day } from '@/shared/lib/dates'
import { newId } from '@/shared/lib/id'
import { formatNumber, normalize, parseDecimal, plural } from '@/shared/lib/text'
import { LOG_WORKOUT } from './actions'
import { clampRest } from './rest'

const MAX_SETS = 20
const MAX_VALUE = 9999

/* ---------- Text and numbers ---------- */

/** Null when empty, undefined when invalid. */
export function parseReps(text: string): number | null | undefined {
  if (!text.trim()) return null
  return /^\d{1,4}$/.test(text.trim()) ? Number(text) : undefined
}

/** Null when empty, undefined when invalid. Keeps two decimals. */
export function parseLoad(text: string): number | null | undefined {
  if (!text.trim()) return null
  const value = parseDecimal(text)
  return value === null || value > MAX_VALUE ? undefined : Math.round(value * 100) / 100
}

/** Text for an input. No thousands separator: "1.000" would be read back as 1. */
export const toInput = (value: number | null) => (value === null ? '' : String(value).replace('.', ','))

function describeSet({ reps, load }: SessionSet): string {
  if (load === null) return reps === null ? 'sem valores' : `${reps}`
  return reps === null ? `${formatNumber(load)} kg` : `${reps} com ${formatNumber(load)} kg`
}

/** "3 × 10 com 40 kg", or one by one when they differ: "10 com 40 kg, 8 com 42,5 kg". */
export function formatSets(sets: SessionSet[]): string {
  const [first] = sets
  if (!first) return ''
  if (sets.some((s) => s.reps !== first.reps || s.load !== first.load)) return sets.map(describeSet).join(', ')
  if (first.reps !== null) return `${sets.length} × ${describeSet(first)}`
  return plural(sets.length, 'série', 'séries') + (first.load === null ? '' : ` com ${formatNumber(first.load)} kg`)
}

export const countSets = (session: WorkoutSession) => session.exercises.reduce((n, e) => n + e.sets.length, 0)
export const countDone = (session: WorkoutSession) =>
  session.exercises.reduce((n, e) => n + e.sets.filter((s) => s.done).length, 0)

/* ---------- Plans ---------- */

/** What is being typed in the editor; numbers stay as text until saved. */
export interface ExerciseDraft {
  id: string
  name: string
  sets: string
  reps: string
  load: string
}

export interface PlanDraft {
  id: string
  name: string
  exercises: ExerciseDraft[]
}

export interface PlanErrors {
  name?: string
  /** Error of the list as a whole. */
  list?: string
  exercises: Record<string, Partial<Record<'name' | 'sets' | 'reps' | 'load', string>>>
}

export const blankExercise = (): ExerciseDraft => ({ id: newId(), name: '', sets: '3', reps: '10', load: '' })
export const blankPlan = (): PlanDraft => ({ id: newId(), name: '', exercises: [blankExercise()] })

export const toDraft = (plan: WorkoutPlan): PlanDraft => ({
  id: plan.id,
  name: plan.name,
  exercises: plan.exercises.map((e) => ({
    id: e.id,
    name: e.name,
    sets: toInput(e.sets),
    reps: toInput(e.reps),
    load: toInput(e.load),
  })),
})

function validatePlan(draft: PlanDraft) {
  const errors: PlanErrors = { exercises: {} }
  const name = draft.name.trim()
  if (!name) errors.name = 'Dê um nome à ficha'
  if (draft.exercises.length === 0) errors.list = 'Adicione pelo menos um exercício'

  const exercises = draft.exercises.map((e): PlanExercise => {
    const [sets, reps, load] = [parseReps(e.sets), parseReps(e.reps), parseLoad(e.load)]
    const problems: PlanErrors['exercises'][string] = {}
    if (!e.name.trim()) problems.name = 'Dê um nome ao exercício'
    if (!sets || sets > MAX_SETS) problems.sets = `De 1 a ${MAX_SETS}`
    if (!reps) problems.reps = 'Use 1 ou mais'
    if (load === undefined) problems.load = 'Ex.: 12,5'
    if (Object.keys(problems).length > 0) errors.exercises[e.id] = problems
    return { id: e.id, name: e.name.trim(), sets: sets ?? 0, reps: reps ?? 0, load: load ?? null }
  })

  const valid = !errors.name && !errors.list && Object.keys(errors.exercises).length === 0
  return { name, exercises, errors: valid ? null : errors }
}

/** Creates or updates the plan. Returns what to fix, or null when saved. */
export async function savePlan(draft: PlanDraft): Promise<PlanErrors | null> {
  const { name, exercises, errors } = validatePlan(draft)
  if (errors) return errors
  await db.transaction('rw', db.workoutPlans, async () => {
    const now = nowIso()
    const createdAt = (await db.workoutPlans.get(draft.id))?.createdAt ?? now
    await db.workoutPlans.put({ id: draft.id, name, exercises, createdAt, updatedAt: now })
  })
  return null
}

export const listPlans = () => db.workoutPlans.orderBy('createdAt').toArray()
export const getPlan = async (id: string) => (await db.workoutPlans.get(id)) ?? null

/** Past workouts stay. Returns the undo. */
export async function deletePlan(id: string): Promise<() => Promise<void>> {
  const plan = await getPlan(id)
  await db.workoutPlans.delete(id)
  return async () => {
    if (plan) await db.workoutPlans.put(plan)
  }
}

/* ---------- Sessions ---------- */

/** Newest first, including the one in progress. */
export const listSessions = () => db.workoutSessions.orderBy('startedAt').reverse().toArray()
export const getSession = async (id: string) => (await db.workoutSessions.get(id)) ?? null
const findActive = () => db.workoutSessions.filter((s) => s.finishedAt === null).first()

/**
 * Sets done the last time each exercise was trained, by exercise id.
 * Only finished workouts count; with `before`, only those started earlier than that instant.
 */
export async function previousSets(exerciseIds: string[], before?: string): Promise<Map<string, SessionSet[]>> {
  const found = new Map<string, SessionSet[]>()
  const table = db.workoutSessions
  const sessions = before === undefined ? table.orderBy('startedAt') : table.where('startedAt').below(before)
  await sessions
    .reverse()
    .until(() => found.size === exerciseIds.length)
    .each((session) => {
      if (session.finishedAt === null) return
      for (const { exerciseId, sets } of session.exercises) {
        const done = sets.filter((s) => s.done)
        if (done.length > 0 && exerciseIds.includes(exerciseId) && !found.has(exerciseId)) found.set(exerciseId, done)
      }
    })
  return found
}

/** Copies the plan, each set prefilled with what was last used, else with the plan's values. */
export function buildSession(plan: WorkoutPlan, previous: Map<string, SessionSet[]>): WorkoutSession {
  return {
    id: newId(),
    planId: plan.id,
    planName: plan.name,
    day: today(),
    startedAt: nowIso(),
    finishedAt: null,
    exercises: plan.exercises.map((e) => {
      const last = previous.get(e.id) ?? []
      const sets = Array.from({ length: e.sets }, (_, i) => {
        const used = last[i] ?? last.at(-1)
        return { reps: used?.reps ?? e.reps, load: used?.load ?? e.load, done: false }
      })
      return { exerciseId: e.id, name: e.name, sets }
    }),
  }
}

/** Starts a workout, or returns the one already in progress. Null when the plan no longer exists. */
export async function startWorkout(planId: string): Promise<{ session: WorkoutSession; isNew: boolean } | null> {
  return db.transaction('rw', db.workoutPlans, db.workoutSessions, async () => {
    const active = await findActive()
    if (active) return { session: active, isNew: false }
    const plan = await getPlan(planId)
    if (!plan) return null
    const session = buildSession(plan, await previousSets(plan.exercises.map((e) => e.id)))
    await db.workoutSessions.add(session)
    return { session, isNew: true }
  })
}

/** Reads and writes in one transaction, so quick changes in a row never overwrite each other. */
async function changeSets(sessionId: string, exerciseId: string, change: (sets: SessionSet[]) => void) {
  await db.workoutSessions.where('id').equals(sessionId).modify((session: WorkoutSession) => {
    const exercise = session.exercises.find((e: SessionExercise) => e.exerciseId === exerciseId)
    if (exercise) change(exercise.sets)
  })
}

const isValidValue = (value: number | null | undefined) => value == null || (value >= 0 && value <= MAX_VALUE)

export async function updateSet(sessionId: string, exerciseId: string, index: number, patch: Partial<SessionSet>) {
  if (!isValidValue(patch.reps) || !isValidValue(patch.load)) return
  await changeSets(sessionId, exerciseId, (sets) => {
    const set = sets[index]
    if (set) Object.assign(set, patch)
  })
}

/** The new set repeats the values of the last one. */
export const addSet = (sessionId: string, exerciseId: string) =>
  changeSets(sessionId, exerciseId, (sets) => {
    sets.push({ reps: null, load: null, ...sets.at(-1), done: false })
  })

/** Keeps at least one set. Returns the undo. */
export async function removeLastSet(sessionId: string, exerciseId: string): Promise<() => Promise<void>> {
  let removed: SessionSet | undefined
  await changeSets(sessionId, exerciseId, (sets) => {
    if (sets.length > 1) removed = sets.pop()
  })
  return () =>
    changeSets(sessionId, exerciseId, (sets) => {
      if (removed) sets.push(removed)
    })
}

/** False when no set is done yet: there is nothing to register. */
export async function finishWorkout(id: string): Promise<boolean> {
  return db.transaction('rw', db.workoutSessions, db.xpEvents, async () => {
    const session = await getSession(id)
    if (!session || countDone(session) === 0) return false
    if (session.finishedAt === null) await db.workoutSessions.update(id, { finishedAt: nowIso() })
    await recordAction(LOG_WORKOUT, id)
    return true
  })
}

/**
 * Only one workout can be in progress. Before bringing one back, drops another that was
 * just started and has nothing done; false when the other one has done sets.
 */
async function makeRoomFor(id: string): Promise<boolean> {
  const active = await findActive()
  if (!active || active.id === id) return true
  if (countDone(active) > 0) return false
  await db.workoutSessions.delete(active.id)
  return true
}

/** Undoes `finishWorkout`. False when another workout is under way. */
export async function reopenWorkout(id: string): Promise<boolean> {
  return db.transaction('rw', db.workoutSessions, db.xpEvents, async () => {
    if (!(await makeRoomFor(id))) return false
    await db.workoutSessions.update(id, { finishedAt: null })
    await undoAction(LOG_WORKOUT, id)
    return true
  })
}

/** Discards or deletes a workout. The undo returns false when another workout is under way. */
export async function deleteSession(id: string): Promise<() => Promise<boolean>> {
  return db.transaction('rw', db.workoutSessions, db.xpEvents, async () => {
    const session = await getSession(id)
    const events = await removeRecordEvents(id)
    await db.workoutSessions.delete(id)
    return () =>
      db.transaction('rw', db.workoutSessions, db.xpEvents, async () => {
        if (!session) return false
        if (session.finishedAt === null && !(await makeRoomFor(id))) return false
        await db.workoutSessions.put(session)
        await restoreEvents(events)
        return true
      })
  })
}

/* ---------- Load history ---------- */

/**
 * Newest first. The same exercise has another id in each plan, so ids that share the latest
 * name are one exercise; the name alone also counts, for sessions from before a rename.
 */
async function readExercises() {
  const sessions = await listSessions()
  const names = new Map<string, string>()
  for (const { exercises } of sessions) {
    for (const e of exercises) if (!names.has(e.exerciseId)) names.set(e.exerciseId, e.name)
  }
  const keys = new Map([...names].map(([id, name]) => [id, normalize(name)]))
  return { finished: sessions.filter((s) => s.finishedAt !== null), names, keys }
}

export interface TrainedExercise {
  exerciseId: string
  name: string
  lastSets: SessionSet[]
}

/** Exercises with done sets in finished workouts, by name. */
export async function listTrainedExercises(): Promise<TrainedExercise[]> {
  const { finished, names, keys } = await readExercises()
  const found = new Map<string, TrainedExercise>()
  for (const { exercises } of finished) {
    for (const { exerciseId, sets } of exercises) {
      const key = keys.get(exerciseId)!
      const done = sets.filter((s) => s.done)
      if (done.length > 0 && !found.has(key)) found.set(key, { exerciseId, name: names.get(exerciseId)!, lastSets: done })
    }
  }
  return [...found.values()].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'))
}

export interface ExerciseHistory {
  /** The latest one; null when the exercise is unknown. */
  name: string | null
  /** Newest first, one per workout. */
  entries: { sessionId: string; day: Day; planName: string; sets: SessionSet[] }[]
  /** Heaviest done set and the first day it was used; null when there was never a load. */
  best: { load: number; day: Day } | null
}

export async function exerciseHistory(exerciseId: string): Promise<ExerciseHistory> {
  const { finished, names, keys } = await readExercises()
  const key = keys.get(exerciseId)
  const history: ExerciseHistory = { name: names.get(exerciseId) ?? null, entries: [], best: null }
  if (key === undefined) return history
  for (const { id, day, planName, exercises } of finished) {
    const sets = exercises
      .filter((e) => keys.get(e.exerciseId) === key || normalize(e.name) === key)
      .flatMap((e) => e.sets.filter((s) => s.done))
    if (sets.length === 0) continue
    history.entries.push({ sessionId: id, day, planName, sets })
    const load = Math.max(...sets.map((s) => s.load ?? 0))
    if (load > 0 && load >= (history.best?.load ?? 0)) history.best = { load, day }
  }
  return history
}

/* ---------- Rest between sets ---------- */

export interface RestSettings {
  seconds: number
  /** Starts by itself when a set is marked. */
  auto: boolean
  sound: boolean
}

const REST_KEYS = { seconds: 'workout.restSeconds', auto: 'workout.restAuto', sound: 'workout.restSound' }

export async function getRestSettings(): Promise<RestSettings> {
  const [seconds, auto, sound] = await Promise.all([
    getSetting(REST_KEYS.seconds, 90),
    getSetting(REST_KEYS.auto, true),
    getSetting(REST_KEYS.sound, false),
  ])
  return { seconds: clampRest(Number(seconds) || 90), auto, sound }
}

export const setRestSetting = <K extends keyof RestSettings>(key: K, value: RestSettings[K]) =>
  setSetting(REST_KEYS[key], typeof value === 'number' ? clampRest(value) : value)

/** Reads and writes in one transaction, so quick taps in a row all count. */
export const stepRestSeconds = (amount: number) =>
  db.transaction('rw', db.settings, async () => {
    const { seconds } = await getRestSettings()
    await setRestSetting('seconds', seconds + amount)
  })
