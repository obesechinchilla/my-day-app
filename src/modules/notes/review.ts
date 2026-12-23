import { useSyncExternalStore } from 'react'
import type { Note } from '@/shared/db'

const HOUR = 3_600_000
/** A fleeting note becomes something else, or goes away, within this time. */
const REVIEW_HOURS = 48

/** Hours until the review, 0 when it is time. Null for a note that needs none: pinned or already reviewed. */
export function hoursToReview(note: Pick<Note, 'pinned' | 'reviewedAt' | 'createdAt'>, now: number): number | null {
  if (note.pinned || note.reviewedAt !== null) return null
  const left = Math.ceil((Date.parse(note.createdAt) - now) / HOUR + REVIEW_HOURS)
  // `now` may be a little behind the creation.
  return Math.min(REVIEW_HOURS, Math.max(0, left))
}

export const isDue = (note: Note, now: number) => hoursToReview(note, now) === 0

export const reviewLabel = (hours: number) => (hours === 0 ? 'Hora de revisar' : `Revisar em até ${hours} h`)

const MINUTE = 60_000
function subscribe(notify: () => void) {
  const timer = setInterval(notify, MINUTE / 2)
  document.addEventListener('visibilitychange', notify)
  return () => {
    clearInterval(timer)
    document.removeEventListener('visibilitychange', notify)
  }
}

/** Now, in ms, to the minute. */
export const useNow = () => useSyncExternalStore(subscribe, () => Math.floor(Date.now() / MINUTE) * MINUTE)
