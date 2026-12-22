import { addDays, type Day } from '@/shared/lib/dates'

/** The first copy waits until there is something worth keeping. */
const FIRST_AFTER_DAYS = 7
const EVERY_DAYS = 30

/** Day from which a copy is due; null when nothing was registered yet. */
export function backupDueDay(lastBackup: Day | null, firstUse: Day | null): Day | null {
  if (lastBackup) return addDays(lastBackup, EVERY_DAYS)
  return firstUse && addDays(firstUse, FIRST_AFTER_DAYS)
}
