import { useSyncExternalStore, type AnchorHTMLAttributes } from 'react'

/** Small hash router: works offline and on any static host, and the phone's back button works. */
function subscribe(notify: () => void) {
  window.addEventListener('hashchange', notify)
  return () => window.removeEventListener('hashchange', notify)
}

const currentPath = () => window.location.hash.replace(/^#/, '') || '/'

export const usePath = () => useSyncExternalStore(subscribe, currentPath)

export function navigate(path: string, options: { replace?: boolean } = {}) {
  if (options.replace) window.location.replace(`#${path}`)
  else window.location.hash = path
}

export function Link({ to, ...rest }: { to: string } & Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'href'>) {
  return <a href={`#${to}`} {...rest} />
}

/** Path segments after `route`, or null when `path` is outside it. */
export function matchRoute(path: string, route: string): string[] | null {
  if (path !== route && !path.startsWith(`${route}/`)) return null
  return path.slice(route.length).split('/').filter(Boolean).map(decodeURIComponent)
}
