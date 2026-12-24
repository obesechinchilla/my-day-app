import { db, type SessionExercise, type SessionSet, type WorkoutSession } from '@/shared/db'
import { newId } from '@/shared/lib/id'
import { normalize } from '@/shared/lib/text'
import { fillSets, getSession, listPlans, MAX_SETS, previousSets } from './data'

/** Like in a new plan. */
const DEFAULT = { sets: 3, reps: 10, load: null }

/** False when it could not go back in full: the new exercise has a done set and stays. */
type Undo = () => Promise<boolean>
/** `taken`: that exercise is already in the workout. Null: there is nothing to change any more. */
type Changed = { undo: Undo } | 'taken' | null

const isDone = (set: SessionSet) => set.done

/** Reads and writes in one transaction. Only the workout under way changes: its plan stays as it is. */
function change<T>(sessionId: string, action: (session: WorkoutSession) => T | Promise<T>): Promise<T | null> {
  return db.transaction('rw', db.workoutSessions, db.workoutPlans, async () => {
    const session = await getSession(sessionId)
    if (!session) return null
    const result = await action(session)
    await db.workoutSessions.put(session)
    return result
  })
}

const findByName = (session: WorkoutSession, name: string) => session.exercises.find((e) => normalize(e.name) === normalize(name))

/** With the values of the last time it was trained, else of any plan that has it. `replaced`: takes its place, with that many sets. */
async function newExercise(session: WorkoutSession, name: string, replaced?: { sets: number; restSeconds: number | null }): Promise<SessionExercise> {
  const exerciseId = newId()
  const last = (await previousSets([{ id: exerciseId, name }], session.startedAt)).get(exerciseId)
  const planned = (await listPlans()).flatMap((p) => p.exercises).find((e) => normalize(e.name) === normalize(name))
  const sets = replaced?.sets ?? planned?.sets ?? Math.min(MAX_SETS, last?.length ?? DEFAULT.sets)
  return {
    exerciseId,
    name: name.trim(),
    restSeconds: replaced ? replaced.restSeconds : (planned?.restSeconds ?? null),
    sets: fillSets({ ...(planned ?? DEFAULT), sets }, last),
  }
}

/** Brings one back. If it was added again meanwhile, there is still only one of it, and no done set is lost. */
function putBack(session: WorkoutSession, exercise: SessionExercise, index: number) {
  if (session.exercises.some((e) => e.exerciseId === exercise.exerciseId)) return
  const again = findByName(session, exercise.name)
  if (!again) session.exercises.splice(index, 0, exercise)
  else if (again.sets.some(isDone)) again.sets.unshift(...exercise.sets.filter(isDone))
  else session.exercises[session.exercises.indexOf(again)] = exercise
}

/** Takes out an exercise put in a moment ago, unless it was already trained. */
function takeBack(session: WorkoutSession, exerciseId: string): boolean {
  const added = session.exercises.find((e) => e.exerciseId === exerciseId)
  if (added?.sets.some(isDone)) return false
  session.exercises = session.exercises.filter((e) => e !== added)
  return true
}

/** Puts one more exercise at the end of the workout. */
export function addExercise(sessionId: string, name: string): Promise<Changed> {
  return change(sessionId, async (session): Promise<Changed> => {
    if (findByName(session, name)) return 'taken'
    const added = await newExercise(session, name)
    session.exercises.push(added)
    return { undo: async () => (await change(sessionId, (now) => takeBack(now, added.exerciseId))) ?? true }
  })
}

/**
 * Does another exercise in place of one, e.g. when the machine is taken. Sets already done stay where they
 * were done, and the new exercise comes right after with the ones still to do.
 */
export function swapExercise(sessionId: string, exerciseId: string, name: string): Promise<Changed> {
  return change(sessionId, async (session): Promise<Changed> => {
    const index = session.exercises.findIndex((e) => e.exerciseId === exerciseId)
    const old = session.exercises[index]
    if (!old) return null
    if (findByName(session, name)) return 'taken'
    const done = old.sets.filter(isDone)
    const left = old.sets.filter((s) => !s.done)
    const added = await newExercise(session, name, { sets: left.length || old.sets.length, restSeconds: old.restSeconds })
    session.exercises.splice(index, 1, ...(done.length ? [{ ...old, sets: done }] : []), added)

    const undo = (now: WorkoutSession) => {
      const kept = now.exercises.find((e) => e.exerciseId === exerciseId)
      // Each one in its own place: they may have been done out of order.
      if (kept) old.sets.forEach((set, i) => void (!set.done && kept.sets.splice(i, 0, set)))
      else {
        const place = now.exercises.findIndex((e) => e.exerciseId === added.exerciseId)
        putBack(now, old, place < 0 ? index : place)
      }
      return takeBack(now, added.exerciseId)
    }
    return { undo: async () => (await change(sessionId, undo)) ?? true }
  })
}

/** Leaves an exercise out of the workout. The last one stays: without it there is no workout. */
export async function removeExercise(sessionId: string, exerciseId: string): Promise<(() => Promise<void>) | null> {
  return change(sessionId, (session) => {
    const index = session.exercises.findIndex((e) => e.exerciseId === exerciseId)
    const removed = session.exercises[index]
    if (!removed || session.exercises.length === 1) return null
    session.exercises.splice(index, 1)
    return async () => {
      await change(sessionId, (now) => putBack(now, removed, index))
    }
  })
}
