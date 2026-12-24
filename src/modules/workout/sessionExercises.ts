import { db, type SessionExercise, type SessionSet, type WorkoutSession } from '@/shared/db'
import { newId } from '@/shared/lib/id'
import { normalize } from '@/shared/lib/text'
import { fillSets, getSession, previousSets } from './data'

/** Like in a new plan. */
const DEFAULT = { sets: 3, reps: 10, load: null }

/** False when it could not go back in full: the new exercise has a done set and stays. */
type Undo = () => Promise<boolean>
/** `taken`: that exercise is already in the workout. Null: there is nothing to change any more. */
type Changed = { undo: Undo } | 'taken' | null

const isDone = (set: SessionSet) => set.done

/** Reads and writes in one transaction. Only the workout under way changes: its plan stays as it is. */
function change<T>(sessionId: string, action: (session: WorkoutSession) => T | Promise<T>): Promise<T | null> {
  return db.transaction('rw', db.workoutSessions, async () => {
    const session = await getSession(sessionId)
    if (!session) return null
    const result = await action(session)
    await db.workoutSessions.put(session)
    return result
  })
}

const isTaken = (session: WorkoutSession, name: string) => session.exercises.some((e) => normalize(e.name) === normalize(name))

/** With the values of the last time it was trained, in any plan. */
async function newExercise(session: WorkoutSession, name: string, sets: number, restSeconds: number | null): Promise<SessionExercise> {
  const exerciseId = newId()
  const last = (await previousSets([{ id: exerciseId, name }], session.startedAt)).get(exerciseId)
  return { exerciseId, name: name.trim(), restSeconds, sets: fillSets({ ...DEFAULT, sets }, last) }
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
    if (isTaken(session, name)) return 'taken'
    const added = await newExercise(session, name, DEFAULT.sets, null)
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
    if (isTaken(session, name)) return 'taken'
    const done = old.sets.filter(isDone)
    const left = old.sets.filter((s) => !s.done)
    const added = await newExercise(session, name, left.length || old.sets.length, old.restSeconds)
    session.exercises.splice(index, 1, ...(done.length ? [{ ...old, sets: done }] : []), added)

    const undo = (now: WorkoutSession) => {
      const kept = now.exercises.find((e) => e.exerciseId === exerciseId)
      if (kept) kept.sets.push(...left)
      else {
        const place = now.exercises.findIndex((e) => e.exerciseId === added.exerciseId)
        now.exercises.splice(place < 0 ? index : place, 0, old)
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
      await change(sessionId, (now) => {
        if (!now.exercises.some((e) => e.exerciseId === exerciseId)) now.exercises.splice(index, 0, removed)
      })
    }
  })
}
