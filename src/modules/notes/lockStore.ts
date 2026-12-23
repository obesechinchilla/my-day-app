import { createStore } from '@/shared/lib/store'
import type { LockKey } from './secret'

/** Key of the password typed last. Forgotten as soon as the app leaves the screen. */
export const lockStore = createStore<LockKey | null>(null)

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden' && lockStore.get()) lockStore.set(null)
})
