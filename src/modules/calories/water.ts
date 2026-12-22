import { db, getSetting, setSetting, type WaterEntry } from '@/shared/db'
import { recordAction, removeRecordEvents, restoreEvents } from '@/shared/gamification'
import { nowIso, nowTime, type Day } from '@/shared/lib/dates'
import { newId } from '@/shared/lib/id'
import { formatNumber, parseDecimal } from '@/shared/lib/text'
import { LOG_WATER } from './actions'

export const MAX_WATER_ML = 5000
export const MAX_WATER_GOAL_ML = 10_000
const GOAL_KEY = 'calories.waterGoal'
/** One tap amounts: glass, large glass and bottle. */
export const WATER_PORTIONS = [200, 300, 500]

/** Accepts "350" and "1.000" (thousands). Returns null when it is not an amount from 1 to `max`. */
export function parseMl(text: string, max = MAX_WATER_ML): number | null {
  const clean = text.trim()
  const value = parseDecimal(/^\d{1,2}\.\d{3}$/.test(clean) ? clean.replace('.', '') : clean)
  if (value === null) return null
  const ml = Math.round(value)
  return ml < 1 || ml > max ? null : ml
}

/** Less than this was surely typed in litres. */
export const MIN_WATER_GOAL_ML = 100

export function parseWaterGoal(text: string): number | null {
  const ml = parseMl(text, MAX_WATER_GOAL_ML)
  return ml !== null && ml >= MIN_WATER_GOAL_ML ? ml : null
}

/** "750 ml", "1,25 L". */
export const formatWater = (ml: number): string => (ml < 1000 ? `${ml} ml` : `${formatNumber(ml / 1000)} L`)

export const totalWater = (entries: Pick<WaterEntry, 'ml'>[]): number => entries.reduce((sum, entry) => sum + entry.ml, 0)

export async function listWater(day: Day): Promise<WaterEntry[]> {
  const entries = await db.water.where('day').equals(day).toArray()
  return entries.sort((a, b) => a.time.localeCompare(b.time) || a.createdAt.localeCompare(b.createdAt))
}

/** Amount registered last, offered again on "Hoje". */
export async function lastWaterMl(): Promise<number> {
  return (await db.water.orderBy('createdAt').last())?.ml ?? WATER_PORTIONS[0]!
}

/** Null when no goal is set. */
export const getWaterGoal = () => getSetting<number | null>(GOAL_KEY, null)

export async function setWaterGoal(ml: number | null): Promise<void> {
  if (ml !== null && (!Number.isInteger(ml) || ml < 1 || ml > MAX_WATER_GOAL_ML)) throw new RangeError(`Invalid water goal: ${ml}`)
  await setSetting(GOAL_KEY, ml)
}

/** Returns the id of the new entry. */
export async function addWater(day: Day, ml: number): Promise<string> {
  if (!Number.isInteger(ml) || ml < 1 || ml > MAX_WATER_ML) throw new RangeError(`Invalid water amount: ${ml}`)
  const entry: WaterEntry = { id: newId(), ml, day, time: nowTime(), createdAt: nowIso() }
  await db.transaction('rw', db.water, db.xpEvents, async () => {
    await db.water.add(entry)
    await recordAction(LOG_WATER, entry.id)
  })
  return entry.id
}

/** Returns the function that brings the entry and its XP back, or null when it was already deleted. */
export async function deleteWater(id: string): Promise<(() => Promise<void>) | null> {
  return db.transaction('rw', db.water, db.xpEvents, async () => {
    const entry = await db.water.get(id)
    if (!entry) return null
    await db.water.delete(id)
    const events = await removeRecordEvents(id)
    return () =>
      db.transaction('rw', db.water, db.xpEvents, async () => {
        await db.water.put(entry)
        await restoreEvents(events)
      })
  })
}
