import { useSyncExternalStore } from 'react'
import { today, type Day } from './dates'

function subscribe(notify: () => void) {
  const timer = setInterval(notify, 30_000)
  document.addEventListener('visibilitychange', notify)
  window.addEventListener('focus', notify)
  return () => {
    clearInterval(timer)
    document.removeEventListener('visibilitychange', notify)
    window.removeEventListener('focus', notify)
  }
}

/** Current local day; re-renders when midnight passes or the app comes back to the foreground. */
export const useToday = (): Day => useSyncExternalStore(subscribe, today)
