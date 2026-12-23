import { db } from '@/shared/db'
import type { Night } from '@/shared/db'
import { recordAction, removeRecordEvents, restoreEvents } from '@/shared/gamification'
import { addDays, isDay, nowIso, today, type Day } from '@/shared/lib/dates'
import { newId } from '@/shared/lib/id'
import { LOG_NIGHT } from './actions'

export type NightFields = Pick<Night, 'day' | 'bedTime' | 'wakeTime'>

const isTime = (text: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(text)
const toMinutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3))

/** Minutes from going to bed to waking up, across midnight or not. Null when a time is missing or both are the same. */
export function minutesAsleep({ bedTime, wakeTime }: Pick<Night, 'bedTime' | 'wakeTime'>): number | null {
  if (!isTime(bedTime) || !isTime(wakeTime)) return null
  return (toMinutes(wakeTime) - toMinutes(bedTime) + 1440) % 1440 || null
}

/** Latest first. */
export async function listNights(): Promise<Night[]> {
  return (await db.nights.orderBy('day').toArray()).reverse()
}

export interface Point {
  day: Day
  /** Null when the night was not registered. */
  minutes: number | null
}

/** One point for each of the last `count` days, oldest first. */
export function lastDays(nights: Night[], count: number, today: Day): Point[] {
  const byDay = new Map(nights.map((n) => [n.day, minutesAsleep(n)]))
  return Array.from({ length: count }, (_, i) => {
    const day = addDays(today, i - count + 1)
    return { day, minutes: byDay.get(day) ?? null }
  })
}

/** Average of the registered nights, or null without any. */
export function average(points: Point[]): number | null {
  const known = points.flatMap((p) => p.minutes ?? [])
  return known.length ? Math.round(known.reduce((sum, m) => sum + m, 0) / known.length) : null
}

/** The middle of some times of the day, going around midnight: 23:00 and 01:00 give 00:00. Null when they are spread all over. */
export function averageTime(times: string[]): string | null {
  const angles = times.map((time) => (toMinutes(time) / 1440) * 2 * Math.PI)
  const [x, y] = [Math.cos, Math.sin].map((f) => angles.reduce((sum, a) => sum + f(a), 0) / times.length) as [number, number]
  if (!(Math.hypot(x, y) > 0.1)) return null
  const minutes = (Math.round((Math.atan2(y, x) / (2 * Math.PI)) * 1440) + 1440) % 1440
  return [Math.floor(minutes / 60), minutes % 60].map((n) => String(n).padStart(2, '0')).join(':')
}

/** Call it in a transaction with the nights. */
const isTaken = async (day: Day, exceptId?: string) => (await db.nights.where('day').equals(day).toArray()).some((n) => n.id !== exceptId)

function check({ day, bedTime, wakeTime }: NightFields): NightFields {
  if (!isDay(day) || day > today()) throw new Error(`Invalid day: ${day}`)
  if (minutesAsleep({ bedTime, wakeTime }) === null) throw new Error('Invalid times')
  return { day, bedTime, wakeTime }
}

/** Null when that day already has a night. */
export function addNight(fields: NightFields): Promise<Night | null> {
  return db.transaction('rw', db.nights, db.xpEvents, async () => {
    const night: Night = { id: newId(), ...check(fields), createdAt: nowIso() }
    if (await isTaken(night.day)) return null
    await db.nights.add(night)
    await recordAction(LOG_NIGHT, night.id)
    return night
  })
}

/** False when that day already has another night. */
export function updateNight(id: string, fields: NightFields): Promise<boolean> {
  return db.transaction('rw', db.nights, async () => {
    const changes = check(fields)
    if (await isTaken(changes.day, id)) return false
    await db.nights.update(id, changes)
    return true
  })
}

/** Returns the undo, or null when it was already gone. The undo gives false when the day got another night since. */
export function deleteNight(id: string): Promise<(() => Promise<boolean>) | null> {
  return db.transaction('rw', db.nights, db.xpEvents, async () => {
    const night = await db.nights.get(id)
    if (!night) return null
    await db.nights.delete(id)
    const events = await removeRecordEvents(id)
    return () =>
      db.transaction('rw', db.nights, db.xpEvents, async () => {
        if (await isTaken(night.day, id)) return false
        await db.nights.put(night)
        await restoreEvents(events)
        return true
      })
  })
}
