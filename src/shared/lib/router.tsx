import { useSyncExternalStore, type AnchorHTMLAttributes } from 'react'
import { ignoreTaps } from './tapGuard'

/** Small hash router: works offline and on any static host, and the phone's back button works. */
function subscribe(notify: () => void) {
  window.addEventListener('hashchange', notify)
  return () => window.removeEventListener('hashchange', notify)
}

const currentPath = () => window.location.hash.replace(/^#/, '') || '/'

/** Kept in each entry of the browser history: the screen of the entry before it. */
const previousPath = (): unknown => (window.history.state as { from?: unknown } | null)?.from

let shown = currentPath()
// Nothing before the first screen. Marked, so coming back to it is not taken for a new entry.
if (!window.history.state) window.history.replaceState({ from: null }, '')
/** Going back takes a moment: a second tap meanwhile would go back twice. */
let isGoingBack = false
function goBack() {
  if (isGoingBack) return
  isGoingBack = true
  window.history.back()
}

let isLeaving = false

let isReplacing = false
let replacedFrom: unknown

window.addEventListener('hashchange', () => {
  // A new entry has no state yet; one reached by going back or forward does.
  if (!window.history.state) window.history.replaceState({ from: isReplacing ? replacedFrom : shown }, '')
  isReplacing = false
  isGoingBack = false
  if (isLeaving) ignoreTaps()
  isLeaving = false
  shown = currentPath()
})

export const usePath = () => useSyncExternalStore(subscribe, currentPath)

export function navigate(path: string, options: { replace?: boolean } = {}) {
  if (options.replace) {
    if (path === currentPath()) return
    // Replacing would leave the same screen twice in a row, and the phone's "back" would seem to do nothing.
    if (path === previousPath()) return goBack()
    isReplacing = true
    replacedFrom = previousPath()
    window.location.replace(`#${path}`)
  } else window.location.hash = path
}

/** After an action that ends the screen, such as saving or deleting. Takes its place in the history, and ignores taps for a moment. */
export function leaveTo(path: string) {
  isLeaving = path !== currentPath()
  if (isLeaving) ignoreTaps()
  navigate(path, { replace: true })
}

export function Link({ to, ...rest }: { to: string } & Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'href'>) {
  return <a href={`#${to}`} {...rest} />
}

/** Link to the previous level. Coming from there it goes back, so the phone's own "back" does not return here later. */
export function BackLink({ to, ...rest }: { to: string } & Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'href' | 'onClick'>) {
  return (
    <Link
      to={to}
      onClick={(event) => {
        if (event.ctrlKey || event.metaKey || event.shiftKey || previousPath() !== to) return
        event.preventDefault()
        goBack()
      }}
      {...rest}
    />
  )
}

/** An address typed or cut by hand may not be valid: it stays as it is, and no record has that id. */
function decode(segment: string): string {
  try {
    return decodeURIComponent(segment)
  } catch {
    return segment
  }
}

/** Path segments after `route`, or null when `path` is outside it. */
export function matchRoute(path: string, route: string): string[] | null {
  if (path !== route && !path.startsWith(`${route}/`)) return null
  return path.slice(route.length).split('/').filter(Boolean).map(decode)
}
