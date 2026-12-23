import { db } from '@/shared/db'
import type { Activity, ActivityKind, WorkoutSession } from '@/shared/db'
import { recordAction, removeRecordEvents, restoreEvents } from '@/shared/gamification'
import { isDay, nowIso, today, weekStart, type Day } from '@/shared/lib/dates'
import { newId } from '@/shared/lib/id'
import { formatMinutes, formatNumber, parseDecimal, plural } from '@/shared/lib/text'
import { LOG_WORKOUT } from './actions'

export interface ActivityType {
  kind: ActivityKind
  name: string
  /** Shown after registering. */
  saved: string
  hasDistance: boolean
  notesHint: string
}

/** Workouts registered without a plan. For another one, add it here and to the kinds in shared/db. */
export const ACTIVITY_TYPES: ActivityType[] = [
  { kind: 'run', name: 'Corrida', saved: 'Corrida registrada', hasDistance: true, notesHint: 'Ex.: na praia, ritmo leve' },
  { kind: 'jiujitsu', name: 'Jiu-jitsu', saved: 'Jiu-jitsu registrado', hasDistance: false, notesHint: 'Ex.: passagem de guarda, 4 rolas' },
]
export const typeOf = (kind: ActivityKind) => ACTIVITY_TYPES.find((t) => t.kind === kind)!

const MAX_MINUTES = 1440
const MAX_KM = 1000

/** Null when empty, undefined when invalid. */
function parseAmount(text: string, max: number, decimals: number): number | null | undefined {
  if (!text.trim()) return null
  const value = parseDecimal(text)
  if (value === null) return undefined
  const rounded = Number(value.toFixed(decimals))
  return rounded > 0 && rounded <= max ? rounded : undefined
}
export const parseMinutes = (text: string) => parseAmount(text, MAX_MINUTES, 0)
export const parseKm = (text: string) => parseAmount(text, MAX_KM, 2)

/** "6:00 min/km". */
function formatPace(minutes: number, km: number): string {
  const seconds = Math.round((minutes * 60) / km)
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')} min/km`
}

/** "5 km em 30 min, 6:00 min/km"; empty when only the day is known. */
export function describeActivity({ minutes, km }: Pick<Activity, 'minutes' | 'km'>): string {
  if (km === null) return minutes === null ? '' : formatMinutes(minutes)
  const distance = `${formatNumber(km)} km`
  return minutes === null ? distance : `${distance} em ${formatMinutes(minutes)}, ${formatPace(minutes, km)}`
}

const newestFirst = (a: Activity, b: Activity) => b.day.localeCompare(a.day) || b.createdAt.localeCompare(a.createdAt)

export const listActivities = async (): Promise<Activity[]> => (await db.activities.toArray()).sort(newestFirst)

export async function latestActivity(): Promise<Activity | null> {
  const last = await db.activities.orderBy('day').last()
  if (!last) return null
  return (await db.activities.where('day').equals(last.day).toArray()).sort(newestFirst)[0]!
}

/** The latest of its kind with a distance or time, to register the same again. */
export async function lastMeasured(kind: ActivityKind): Promise<Activity | null> {
  return (await listActivities()).find((a) => a.kind === kind && (a.minutes !== null || a.km !== null)) ?? null
}

/** "3 treinos nesta semana, 5 km de corrida"; empty before the first of the week. */
export function weekText(sessions: Pick<WorkoutSession, 'day'>[], activities: Activity[], today: Day): string {
  const start = weekStart(today)
  const isInWeek = ({ day }: { day: Day }) => day >= start && day <= today
  const mine = activities.filter(isInWeek)
  const count = sessions.filter(isInWeek).length + mine.length
  if (count === 0) return ''
  const km = Math.round(mine.reduce((sum, a) => sum + (a.km ?? 0), 0) * 100) / 100
  return `${plural(count, 'treino', 'treinos')} nesta semana${km > 0 ? `, ${formatNumber(km)} km de corrida` : ''}`
}

/** The text of `weekText` with what is saved. */
export async function thisWeek(today: Day): Promise<string> {
  const from = weekStart(today)
  const sessions = await db.workoutSessions.where('day').aboveOrEqual(from).toArray()
  return weekText(sessions.filter((s) => s.finishedAt !== null), await db.activities.where('day').aboveOrEqual(from).toArray(), today)
}

export type ActivityFields = Pick<Activity, 'day' | 'minutes' | 'km' | 'notes'>

function clean(kind: ActivityKind, { day, minutes, km, notes }: ActivityFields): ActivityFields {
  const isAmount = (value: number | null, max: number) => value === null || (value > 0 && value <= max)
  if (!isDay(day) || day > today()) throw new Error(`Invalid day: ${day}`)
  if (!isAmount(minutes, MAX_MINUTES) || !isAmount(km, MAX_KM)) throw new Error('Invalid amount')
  return { day, minutes, km: typeOf(kind).hasDistance ? km : null, notes: notes.trim() }
}

export async function addActivity(kind: ActivityKind, fields: ActivityFields): Promise<Activity> {
  const activity: Activity = { id: newId(), kind, ...clean(kind, fields), createdAt: nowIso() }
  await db.transaction('rw', db.activities, db.xpEvents, async () => {
    await db.activities.add(activity)
    await recordAction(LOG_WORKOUT, activity.id)
  })
  return activity
}

export async function updateActivity({ id, kind }: Activity, fields: ActivityFields): Promise<void> {
  await db.activities.update(id, clean(kind, fields))
}

/** Returns the undo, or null when it was already gone. */
export function deleteActivity(id: string): Promise<(() => Promise<void>) | null> {
  return db.transaction('rw', db.activities, db.xpEvents, async () => {
    const activity = await db.activities.get(id)
    if (!activity) return null
    await db.activities.delete(id)
    const events = await removeRecordEvents(id)
    return () =>
      db.transaction('rw', db.activities, db.xpEvents, async () => {
        await db.activities.put(activity)
        await restoreEvents(events)
      })
  })
}
