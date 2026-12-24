import { useEffect } from 'react'

/** Without a touch for this long, the phone was put away: the screen may go off and save the battery. */
export const SCREEN_ON_MS = 15 * 60_000

/** False on older phones, where the screen goes off as usual. */
export const canKeepScreenOn = () => 'wakeLock' in navigator

/**
 * Keeps the screen on while `active` and in use, for screens looked at with the hands busy. The phone
 * lets go of it when the app is hidden, and may refuse it, e.g. to save the battery: each touch asks again.
 */
export function useScreenOn(active: boolean): void {
  useEffect(() => {
    if (!active || !canKeepScreenOn()) return
    let lock: WakeLockSentinel | null = null
    let isAsking = false
    let isOver = false
    let idle: ReturnType<typeof setTimeout> | undefined

    const letGo = () => {
      lock?.release().catch(() => {})
      lock = null
    }
    const keep = async () => {
      clearTimeout(idle)
      idle = setTimeout(letGo, SCREEN_ON_MS)
      if (isAsking || (lock && !lock.released) || document.visibilityState !== 'visible') return
      isAsking = true
      try {
        lock = await navigator.wakeLock.request('screen')
        // The screen was left while the phone was answering.
        if (isOver) letGo()
      } catch {
        // Refused: nothing is lost, and the next touch asks again.
      } finally {
        isAsking = false
      }
    }

    void keep()
    const events = ['click', 'touchend', 'keydown', 'visibilitychange']
    for (const event of events) document.addEventListener(event, keep, { passive: true })
    return () => {
      isOver = true
      clearTimeout(idle)
      for (const event of events) document.removeEventListener(event, keep)
      letGo()
    }
  }, [active])
}
