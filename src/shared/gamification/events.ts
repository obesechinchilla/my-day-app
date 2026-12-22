import { db, type XpEvent } from '@/shared/db'
import { nowIso, today } from '@/shared/lib/dates'
import type { XpAction } from './types'

const eventId = (action: XpAction, recordId: string) => `${action.id}:${recordId}`

/**
 * Says that an action happened. Safe to repeat: a record scores once per action.
 * Call it inside the transaction that saves the record, listing `db.xpEvents` in it.
 * The event belongs to the day it is recorded, not to the record's own day.
 */
export async function recordAction(action: XpAction, recordId: string): Promise<void> {
  const id = eventId(action, recordId)
  await db.transaction('rw', db.xpEvents, async () => {
    if (await db.xpEvents.get(id)) return
    await db.xpEvents.add({
      id,
      action: action.id,
      moduleId: action.moduleId,
      recordId,
      day: today(),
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
