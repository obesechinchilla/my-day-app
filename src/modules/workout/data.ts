import { db, getSetting, setSetting } from '@/shared/db'
import type { PlanExercise, SessionExercise, SessionSet, WorkoutPlan, WorkoutSession } from '@/shared/db'
import { recordAction, removeRecordEvents, restoreEvents, undoAction } from '@/shared/gamification'
import { nowIso, today, type Day } from '@/shared/lib/dates'
import { newId } from '@/shared/lib/id'
import { formatNumber, normalize, parseDecimal, plural } from '@/shared/lib/text'
import { LOG_WORKOUT } from './actions'
import { areTwoListed, isSameExercise } from './exercises'
import { clampRest } from './rest'

export const MAX_SETS = 20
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

const MAX_RIR = 10

/** Repetitions in reserve. Null when empty, undefined when invalid. */
export function parseRir(text: string): number | null | undefined {
  const value = parseReps(text)
  return value != null && value > MAX_RIR ? undefined : value
}

/** Text for an input. No thousands separator: "1.000" would be read back as 1. */
export const toInput = (value: number | null) => (value === null ? '' : String(value).replace('.', ','))

/** Sets in a row with the same load; `only` when there is no other group. */
function describeGroup(sets: SessionSet[], only: boolean): string {
  const { reps, load } = sets[0]!
  const kg = load === null ? '' : `${formatNumber(load)} kg`
  if (reps === null) {
    if (!only && sets.length === 1) return kg || 'sem valores'
    return plural(sets.length, 'série', 'séries') + (kg && ` com ${kg}`)
  }
  const isEqual = sets.every((s) => s.reps === reps)
  const list = sets.map((s) => s.reps)
  const text = !isEqual
    ? `${list.slice(0, -1).join(', ')} e ${list.at(-1)}`
    : only || sets.length > 1
      ? `${sets.length} × ${reps}`
      : `${reps}`
  return text + (kg && ` com ${kg}`)
}

/** Says each load once: "3 × 10 com 40 kg", "10, 10 e 8 com 25 kg", "2 × 10 com 40 kg, 8 com 42,5 kg". */
export function formatSets(sets: SessionSet[]): string {
  const groups: SessionSet[][] = []
  for (const set of sets) {
    const group = groups.at(-1)
    const last = group?.[0]
    if (group && last && last.load === set.load && (last.reps === null) === (set.reps === null)) group.push(set)
    else groups.push([set])
  }
  const text = groups.map((group) => describeGroup(group, groups.length === 1)).join(', ')
  const rir = formatRir(sets)
  return rir ? `${text} (${rir})` : text
}

export const countSets = (session: WorkoutSession) => session.exercises.reduce((n, e) => n + e.sets.length, 0)
export const countDone = (session: WorkoutSession) =>
  session.exercises.reduce((n, e) => n + e.sets.filter((s) => s.done).length, 0)

/** "RIR 2", "RIR 3, 2 e 0", with a dash for a set without it; empty when none has it. */
function formatRir(sets: SessionSet[]): string {
  if (sets.every((s) => s.rir === null)) return ''
  if (sets.every((s) => s.rir === sets[0]!.rir)) return `RIR ${sets[0]!.rir}`
  const list = sets.map((s) => s.rir ?? '–')
  return `RIR ${list.slice(0, -1).join(', ')} e ${list.at(-1)}`
}

/* ---------- Plans ---------- */

/** What is being typed in the editor; numbers stay as text until saved. */
export interface ExerciseDraft {
  id: string
  name: string
  sets: string
  reps: string
  load: string
  /** Seconds of rest; empty for the one of the app. Missing in drafts of earlier versions. */
  rest?: string
  /** The name came from a suggestion, so it may be another exercise and not a new spelling. */
  picked?: boolean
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

type DraftValues = Pick<ExerciseDraft, 'sets' | 'reps' | 'load'>
const DEFAULT_VALUES: DraftValues = { sets: '3', reps: '10', load: '' }

export const blankExercise = (): ExerciseDraft => ({ id: newId(), name: '', ...DEFAULT_VALUES, rest: '' })

/**
 * Names the exercise. Values nobody typed (the defaults, or `filled` by an earlier choice) become
 * those of the last time it was trained.
 */
export function chooseExercise(draft: ExerciseDraft, { name, last }: KnownExercise, filled?: DraftValues): ExerciseDraft {
  const isUntouched = [DEFAULT_VALUES, filled].some(
    (v) => v && v.sets === draft.sets && v.reps === draft.reps && v.load === draft.load,
  )
  if (!isUntouched) return { ...draft, name, picked: true }
  // A plan needs at least one repetition.
  return { ...draft, name, picked: true, reps: last?.reps ? toInput(last.reps) : DEFAULT_VALUES.reps, load: toInput(last?.load ?? null) }
}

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
    rest: toInput(e.restSeconds),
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
    return { id: e.id, name: e.name.trim(), sets: sets ?? 0, reps: reps ?? 0, load: load ?? null, restSeconds: e.rest ? clampRest(Number(e.rest)) : null }
  })

  const valid = !errors.name && !errors.list && Object.keys(errors.exercises).length === 0
  return { name, exercises, errors: valid ? null : errors }
}

/**
 * Creates or updates the plan. Returns what to fix, or null when saved. An exercise swapped for
 * another gets a new id, or it would inherit the loads of the old one.
 */
export async function savePlan(draft: PlanDraft): Promise<PlanErrors | null> {
  const { name, exercises, errors } = validatePlan(draft)
  if (errors) return errors
  await db.transaction('rw', db.workoutPlans, async () => {
    const now = nowIso()
    const saved = await db.workoutPlans.get(draft.id)
    const picked = new Set(draft.exercises.filter((e) => e.picked).map((e) => e.id))
    const isSwapped = (e: { id: string; name: string }) => {
      const before = saved?.exercises.find((old) => old.id === e.id)
      return before && (areTwoListed(before.name, e.name) || (picked.has(e.id) && !isSameExercise(before.name, e.name)))
    }
    await db.workoutPlans.put({
      id: draft.id,
      name,
      exercises: exercises.map((e) => (isSwapped(e) ? { ...e, id: newId() } : e)),
      createdAt: saved?.createdAt ?? now,
      updatedAt: now,
    })
  })
  return null
}

export const listPlans = () => db.workoutPlans.orderBy('createdAt').toArray()
export const getPlan = async (id: string) => (await db.workoutPlans.get(id)) ?? null

/** Past workouts stay. Returns the undo, or null when it was already gone. */
export async function deletePlan(id: string): Promise<(() => Promise<void>) | null> {
  const plan = await getPlan(id)
  if (!plan) return null
  await db.workoutPlans.delete(id)
  return async () => {
    await db.workoutPlans.put(plan)
  }
}

/* ---------- Sessions ---------- */

/** Newest first, including the one in progress. */
export const listSessions = () => db.workoutSessions.orderBy('startedAt').reverse().toArray()
/** For a glance: the one in progress, if any, is always among the newest. */
export const listLatestSessions = () => db.workoutSessions.orderBy('startedAt').reverse().limit(10).toArray()
export const getSession = async (id: string) => (await db.workoutSessions.get(id)) ?? null
const findActive = () => db.workoutSessions.filter((s) => s.finishedAt === null).first()

/** Sessions read at a time: the last time is nearly always in the first ones. */
const PREVIOUS_PAGE = 30

/**
 * Sets done the last time each exercise was trained, by the id given. Like in `exerciseHistory`, the same
 * exercise has another id in each plan, so the name counts too; in one workout, the same id comes first.
 * Only finished workouts count; with `before`, only those started earlier than that instant.
 */
export async function previousSets(
  exercises: { id: string; name: string }[],
  before?: string,
): Promise<Map<string, SessionSet[]>> {
  const found = new Map<string, SessionSet[]>()
  let missing = exercises.map(({ id, name }) => ({ id, key: normalize(name) }))
  /** Latest name of each id, as sessions come newest first. */
  const latest = new Map<string, string>()
  const table = db.workoutSessions

  for (let offset = 0; missing.length > 0; offset += PREVIOUS_PAGE) {
    const sorted = before === undefined ? table.orderBy('startedAt') : table.where('startedAt').below(before)
    const page = await sorted.reverse().offset(offset).limit(PREVIOUS_PAGE).toArray()
    for (const session of page) {
      const trained = session.exercises.map((e) => {
        const key = normalize(e.name)
        if (!latest.has(e.exerciseId)) latest.set(e.exerciseId, key)
        return { id: e.exerciseId, keys: [key, latest.get(e.exerciseId)], done: e.sets.filter((s) => s.done) }
      })
      if (session.finishedAt === null) continue
      const withSets = trained.filter((e) => e.done.length > 0)
      missing = missing.filter(({ id, key }) => {
        const match = withSets.find((e) => e.id === id) ?? withSets.find((e) => e.keys.includes(key))
        if (match) found.set(id, match.done)
        return !match
      })
    }
    if (page.length < PREVIOUS_PAGE) break
  }
  return found
}

/** What was done before in the exercises that a workout has now, which may change along the way. */
export async function setsBefore(sessionId: string): Promise<Map<string, SessionSet[]>> {
  const session = await getSession(sessionId)
  return session ? previousSets(session.exercises.map((e) => ({ id: e.exerciseId, name: e.name })), session.startedAt) : new Map()
}

/** New sets, each prefilled with what was last used, else with the values given. */
export function fillSets({ sets, reps, load }: Pick<PlanExercise, 'sets' | 'reps' | 'load'>, last: SessionSet[] = []): SessionSet[] {
  // One blank load among others was forgotten; all blank means it was done without load.
  const usualLoad = last.length && last.every((s) => s.load === null) ? null : load
  return Array.from({ length: sets }, (_, i) => {
    const used = last[i] ?? last.at(-1)
    return { reps: used?.reps ?? reps, load: used?.load ?? usualLoad, rir: null, done: false }
  })
}

/** Copies the plan. */
export function buildSession(plan: WorkoutPlan, previous: Map<string, SessionSet[]>): WorkoutSession {
  return {
    id: newId(),
    planId: plan.id,
    planName: plan.name,
    day: today(),
    startedAt: nowIso(),
    finishedAt: null,
    exercises: plan.exercises.map((e) => ({
      exerciseId: e.id,
      name: e.name,
      restSeconds: e.restSeconds,
      sets: fillSets(e, previous.get(e.id)),
    })),
  }
}

/** Starts a workout, or returns the one already in progress. One of another plan with nothing done gives way. Null when the plan no longer exists. */
export async function startWorkout(planId: string): Promise<{ session: WorkoutSession; isNew: boolean } | null> {
  return db.transaction('rw', db.workoutPlans, db.workoutSessions, async () => {
    const active = await findActive()
    const plan = await getPlan(planId)
    if (active && (!plan || active.planId === planId || !(await makeRoomFor(planId)))) return { session: active, isNew: false }
    if (!plan) return null
    const session = buildSession(plan, await previousSets(plan.exercises))
    await db.workoutSessions.add(session)
    return { session, isNew: true }
  })
}

/** Reads and writes in one transaction, so quick changes in a row never overwrite each other. */
async function changeSets(
  sessionId: string,
  exerciseId: string,
  change: (sets: SessionSet[], session: WorkoutSession) => void,
) {
  await db.workoutSessions.where('id').equals(sessionId).modify((session: WorkoutSession) => {
    const exercise = session.exercises.find((e: SessionExercise) => e.exerciseId === exerciseId)
    if (exercise) change(exercise.sets, session)
  })
}

const isValidValue = (value: number | null | undefined) => value == null || (value >= 0 && value <= MAX_VALUE)

/** A finished workout keeps at least one done set, as `finishWorkout` requires: its XP came from that. */
const isLastDone = (session: WorkoutSession, set: SessionSet) =>
  session.finishedAt !== null && set.done && countDone(session) === 1

/**
 * False when refused: it would leave a finished workout with nothing done.
 * With `loadBefore`, the load of a done set goes on to the next ones that still have the old load.
 */
export async function updateSet(
  sessionId: string,
  exerciseId: string,
  index: number,
  patch: Partial<SessionSet>,
  loadBefore?: number | null,
): Promise<boolean> {
  if (![patch.reps, patch.load, patch.rir].every(isValidValue)) return true
  let refused = false
  await changeSets(sessionId, exerciseId, (sets, session) => {
    const set = sets[index]
    if (!set) return
    refused = patch.done === false && isLastDone(session, set)
    if (refused) return
    // Opened on another day and left untouched: the workout is the one of today.
    if (patch.done && session.finishedAt === null && session.day !== today() && countDone(session) === 0) {
      session.day = today()
      session.startedAt = nowIso()
    }
    Object.assign(set, patch)
    if (!set.done || loadBefore === undefined) return
    for (const next of sets.slice(index + 1)) if (!next.done && next.load === loadBefore) next.load = set.load
  })
  return !refused
}

/** The new set repeats the values of the last one, but not how hard it was. */
export const addSet = (sessionId: string, exerciseId: string) =>
  changeSets(sessionId, exerciseId, (sets, session) => {
    // In a finished workout, a set is only added because it was done.
    sets.push({ reps: null, load: null, ...sets.at(-1), rir: null, done: session.finishedAt !== null })
  })

/** Keeps at least one set. Returns the undo, or false when refused for the same reason as in `updateSet`. */
export async function removeLastSet(sessionId: string, exerciseId: string): Promise<(() => Promise<void>) | false> {
  let removed: SessionSet | undefined
  let index = 0
  let refused = false
  await changeSets(sessionId, exerciseId, (sets, session) => {
    const last = sets.at(-1)
    if (!last || sets.length <= 1) return
    refused = isLastDone(session, last)
    if (refused) return
    removed = sets.pop()
    index = sets.length
  })
  if (refused) return false
  return () =>
    changeSets(sessionId, exerciseId, (sets) => {
      // In its own place: undos of two removals can come in any order.
      if (removed) sets.splice(index, 0, removed)
    })
}

/** False when no set is done yet: there is nothing to register. */
export async function finishWorkout(id: string): Promise<boolean> {
  return db.transaction('rw', db.workoutSessions, db.xpEvents, async () => {
    const session = await getSession(id)
    if (!session || countDone(session) === 0) return false
    if (session.finishedAt === null) await db.workoutSessions.update(id, { finishedAt: nowIso() })
    // Finished late, or past midnight: the XP is of the day trained.
    await recordAction(LOG_WORKOUT, id, session.day)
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

/** Discards or deletes a workout. Null when already gone; the undo returns false when another workout is under way. */
export async function deleteSession(id: string): Promise<(() => Promise<boolean>) | null> {
  return db.transaction('rw', db.workoutSessions, db.xpEvents, async () => {
    const session = await getSession(id)
    if (!session) return null
    const events = await removeRecordEvents(id)
    await db.workoutSessions.delete(id)
    return () =>
      db.transaction('rw', db.workoutSessions, db.xpEvents, async () => {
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

export interface KnownExercise {
  /** Latest spelling. */
  name: string
  /** First set done the last time it was trained; null when it never was. */
  last: SessionSet | null
}

/** Exercises of every plan and workout, latest used first. A renamed one appears only with its latest name. */
export async function listKnownExercises(): Promise<KnownExercise[]> {
  const [sessions, plans] = await Promise.all([listSessions(), listPlans()])
  const uses = [
    ...sessions.map((s) => ({ at: s.startedAt, exercises: s.exercises.map((e) => ({ id: e.exerciseId, name: e.name })) })),
    ...plans.map((p) => ({ at: p.updatedAt, exercises: p.exercises })),
  ].sort((a, b) => b.at.localeCompare(a.at))

  const keys = new Map<string, string>()
  const known = new Map<string, KnownExercise>()
  for (const { id, name } of uses.flatMap((use) => use.exercises)) {
    if (keys.has(id)) continue
    const key = normalize(name)
    keys.set(id, key)
    if (!known.has(key)) known.set(key, { name, last: null })
  }
  for (const session of sessions) {
    if (session.finishedAt === null) continue
    for (const { exerciseId, sets } of session.exercises) {
      const exercise = known.get(keys.get(exerciseId)!)
      if (exercise) exercise.last ??= sets.find((s) => s.done) ?? null
    }
  }
  return [...known.values()]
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

const SCREEN_ON_KEY = 'workout.screenOn'
/** The screen stays on during a workout, which has minutes between touches. */
export const getScreenOn = () => getSetting(SCREEN_ON_KEY, true)
export const setScreenOn = (on: boolean) => setSetting(SCREEN_ON_KEY, on)

/** Reads and writes in one transaction, so quick taps in a row all count. */
export const stepRestSeconds = (amount: number) =>
  db.transaction('rw', db.settings, async () => {
    const { seconds } = await getRestSettings()
    await setRestSetting('seconds', seconds + amount)
  })
