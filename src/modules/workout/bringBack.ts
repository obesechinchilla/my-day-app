import { navigate } from '@/shared/lib/router'
import { showToast } from '@/shared/ui'

/** Undo of a discarded workout, refused because of the one in progress. That may take longer than a message stays. */
let waiting: (() => Promise<void>) | null = null

/** Runs an undo that brings a workout back, then opens it. When refused, the undo stays at hand. */
export async function bringBack(id: string, undo: () => Promise<boolean>, isDiscarded = false) {
  const retry = () => bringBack(id, undo, isDiscarded)
  if (await undo()) {
    if (isDiscarded) waiting = null
    navigate(`/academia/treino/${id}`)
    return
  }
  if (isDiscarded) waiting = retry
  showToast('Conclua primeiro o treino em andamento', { undo: retry })
}

/** Offers the refused undo again, now that no workout is in progress. Goes before the message of what just ended. */
export function offerWaiting() {
  if (waiting) showToast('Treino descartado antes', { undo: waiting })
  waiting = null
}
