import { createStore } from '@/shared/lib/store'
import type { LockKey } from './secret'

/** Key of the password typed last. Forgotten as soon as the app leaves the screen. */
export const lockStore = createStore<LockKey | null>(null)

let timesHidden = 0

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'hidden') return
  timesHidden++
  if (lockStore.get()) lockStore.set(null)
})

/** Call it before slow work with a key. The function it gives tells whether the app stayed on the screen since: if not, the key is no longer welcome. */
export function watchScreen(): () => boolean {
  const before = timesHidden
  return () => timesHidden === before
}
