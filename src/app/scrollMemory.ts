import { useLayoutEffect, useRef } from 'react'
import { isPlaceKept } from '@/shared/lib/keepPlace'

const GIVE_UP_MS = 1500

/** Position of each screen on the way here, so going back shows the same place. */
export function createScrollMemory() {
  const trail: { path: string; top: number }[] = []
  const places = new Map<string, number>()
  return {
    /** Call when leaving `from`, before the screen changes. */
    leave(from: string, top: number) {
      trail.push({ path: from, top })
      places.set(from, top)
      if (trail.length > 30) trail.shift()
    },
    /** Where `to` should open: its old place when it is the screen we came from or asked to be kept, else the top. */
    enter(to: string): number {
      // The last item is the screen just left; the one before it is where a "back" leads.
      const before = trail.at(-2)
      if (before?.path !== to) return isPlaceKept(to) ? (places.get(to) ?? 0) : 0
      trail.splice(-2)
      return before.top
    },
  }
}

const memory = createScrollMemory()
let leftAt = 0

if (typeof window !== 'undefined') {
  window.history.scrollRestoration = 'manual'
  // Registered before React listens to the address, so the old screen is still there.
  window.addEventListener('hashchange', () => {
    leftAt = window.scrollY
  })
}

/** Scrolls on each change of `path`. Data arrives after the screen, so it waits for the page to be tall enough. */
export function useScrollMemory(path: string) {
  const last = useRef(path)
  useLayoutEffect(() => {
    if (last.current === path) return
    memory.leave(last.current, leftAt)
    last.current = path
    const top = memory.enter(path)
    window.scrollTo(0, top)
    if (top === 0) return
    const tryAgain = () => {
      window.scrollTo(0, top)
      if (Math.abs(window.scrollY - top) < 2) stop()
    }
    const observer = new ResizeObserver(tryAgain)
    const timer = setTimeout(() => stop(), GIVE_UP_MS)
    // The user took over.
    const stop = () => {
      observer.disconnect()
      clearTimeout(timer)
      for (const type of ['touchstart', 'wheel', 'keydown']) window.removeEventListener(type, stop)
    }
    for (const type of ['touchstart', 'wheel', 'keydown']) window.addEventListener(type, stop, { passive: true })
    observer.observe(document.body)
    return stop
  }, [path])
}
