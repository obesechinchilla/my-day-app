import { db, type XpEvent } from '@/shared/db'
import { nowIso, today, type Day } from '@/shared/lib/dates'
import type { XpAction } from './types'

/** An action undone and done again this soon was a wrong tap, or its correction. */
const CORRECTION_MS = 5 * 60_000
const undone = new Map<string, { event: XpEvent; until: number }>()

const eventId = (action: XpAction, recordId: string) => `${action.id}:${recordId}`

/**
 * Says that an action happened. Safe to repeat: a record scores once per action.
 * Call it inside the transaction that saves the record, listing `db.xpEvents` in it.
 * The event belongs to the day it is recorded, not to the record's own day. `day` is for what is still part of
 * the evening before. Undone a moment ago, the event comes back as it was, so a wrong tap never moves its XP.
 */
export async function recordAction(action: XpAction, recordId: string, day: Day = today()): Promise<void> {
  const id = eventId(action, recordId)
  await db.transaction('rw', db.xpEvents, async () => {
    if (await db.xpEvents.get(id)) return
    const before = undone.get(id)
    undone.delete(id)
    if (before && Date.now() < before.until) return void (await db.xpEvents.add(before.event))
    await db.xpEvents.add({
      id,
      action: action.id,
      moduleId: action.moduleId,
      recordId,
      day,
      at: nowIso(),
      xp: action.xp,
      dailyLimit: action.dailyLimit,
    })
  })
}

/** Says that an action was undone, e.g. a task was reopened. Returns what was removed. */
export async function undoAction(action: XpAction, recordId: string): Promise<XpEvent[]> {
  return db.transaction('rw', db.xpEvents, async () => {
    const event = await db.xpEvents.get(eventId(action, recordId))
    if (!event) return []
    await db.xpEvents.delete(event.id)
    undone.set(event.id, { event, until: Date.now() + CORRECTION_MS })
    return [event]
  })
}

/** Removes every event of a deleted record. Keep the result to pass to `restoreEvents` on undo. */
export async function removeRecordEvents(recordId: string): Promise<XpEvent[]> {
  return db.transaction('rw', db.xpEvents, async () => {
    const events = await db.xpEvents.where('recordId').equals(recordId).toArray()
    await db.xpEvents.bulkDelete(events.map((e) => e.id))
    return events
  })
}

/** Puts events back exactly as they were, keeping their day. */
export async function restoreEvents(events: XpEvent[]): Promise<void> {
  await db.xpEvents.bulkPut(events)
}

export const listEvents = () => db.xpEvents.toArray()

/** Day of the first event still counted, or null before any. */
export const firstEventDay = async () => (await db.xpEvents.orderBy('day').first())?.day ?? null
