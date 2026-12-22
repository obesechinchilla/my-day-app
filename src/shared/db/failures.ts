import { Dexie } from 'dexie'

/** Whether a rejection came from the database: full storage, connection closed by the phone, and so on. */
const isDatabaseError = (reason: unknown) => reason instanceof Dexie.DexieError || reason instanceof DOMException

/** Tells about writes that failed where the screen has no message of its own, so nothing is lost in silence. */
export function watchFailedWrites(tell: () => void, target: EventTarget = window): () => void {
  const listen = (event: Event) => {
    if (isDatabaseError((event as PromiseRejectionEvent).reason)) tell()
  }
  target.addEventListener('unhandledrejection', listen)
  return () => target.removeEventListener('unhandledrejection', listen)
}
