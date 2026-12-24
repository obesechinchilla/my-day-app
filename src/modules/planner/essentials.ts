import { db } from '@/shared/db'
import type { Essential } from '@/shared/db'
import { recordAction, undoAction } from '@/shared/gamification'
import { addDays, isDay, nowIso, nowTime, today, type Day } from '@/shared/lib/dates'
import { newId } from '@/shared/lib/id'
import { normalize } from '@/shared/lib/text'
import { CHECK_ESSENTIAL } from './actions'

/** Days that can still be marked, today included. */
export const DAYS_SHOWN = 7

/** Until this hour, the day before is still going on for who did not sleep yet. */
export const NIGHT_UNTIL = 4

/** Day whose XP a mark made now counts for: marked late at night, the evening before, so it leaves the limit of the new day free. */
const xpDay = (day: Day): Day => (day === addDays(today(), -1) && Number(nowTime().slice(0, 2)) < NIGHT_UNTIL ? day : today())

export interface EssentialView {
  essential: Essential
  /** Days done among the last ones. */
  days: Set<Day>
}

const checkId = (essentialId: string, day: Day) => `${essentialId}|${day}`

/** The ones still in the list, oldest first, so none changes place. */
const listActive = async () =>
  (await db.essentials.toArray()).filter((e) => e.endedAt === null).sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id))

export async function listEssentials(day: Day): Promise<EssentialView[]> {
  const active = await listActive()
  const checks = await db.essentialChecks.where('day').between(addDays(day, 1 - DAYS_SHOWN), day, true, true).toArray()
  return active.map((essential) => ({ essential, days: new Set(checks.filter((c) => c.essentialId === essential.id).map((c) => c.day)) }))
}

/** Call it in a transaction with the habits. */
const isTaken = async (name: string, exceptId?: string) => (await listActive()).some((e) => e.id !== exceptId && normalize(e.name) === normalize(name))

function clean(name: string): string {
  const text = name.trim()
  if (!text) throw new Error('A habit needs a name')
  return text
}

/** False when it is already in the list. */
export function addEssential(name: string): Promise<boolean> {
  return db.transaction('rw', db.essentials, async () => {
    const text = clean(name)
    if (await isTaken(text)) return false
    await db.essentials.add({ id: newId(), name: text, endedAt: null, createdAt: nowIso() })
    return true
  })
}

/** False when another one has that name. */
export function renameEssential(id: string, name: string): Promise<boolean> {
  return db.transaction('rw', db.essentials, async () => {
    const text = clean(name)
    if (await isTaken(text, id)) return false
    await db.essentials.update(id, { name: text })
    return true
  })
}

/** Takes it out of the list. What was done, and its XP, stays. Returns the undo, or null when it was already out. */
export function endEssential(id: string): Promise<(() => Promise<void>) | null> {
  return db.transaction('rw', db.essentials, async () => {
    const essential = await db.essentials.get(id)
    if (!essential || essential.endedAt) return null
    await db.essentials.update(id, { endedAt: nowIso() })
    return async () => {
      await db.essentials.update(id, { endedAt: null })
    }
  })
}

export function setEssentialDone(id: string, day: Day, done: boolean): Promise<void> {
  if (!isDay(day) || day > today()) throw new Error(`Invalid day: ${day}`)
  return db.transaction('rw', db.essentials, db.essentialChecks, db.xpEvents, async () => {
    const check = checkId(id, day)
    if (!(await db.essentials.get(id)) || Boolean(await db.essentialChecks.get(check)) === done) return
    if (done) {
      await db.essentialChecks.add({ id: check, essentialId: id, day, createdAt: nowIso() })
      await recordAction(CHECK_ESSENTIAL, check, xpDay(day))
    } else {
      await db.essentialChecks.delete(check)
      await undoAction(CHECK_ESSENTIAL, check)
    }
  })
}
