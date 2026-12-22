import { createStore } from '@/shared/lib/store'

export type Theme = 'system' | 'light' | 'dark'

/** In localStorage, not in the database, so index.html applies it before the first paint. */
function read(): Theme {
  try {
    const value = localStorage.getItem('theme')
    return value === 'light' || value === 'dark' ? value : 'system'
  } catch {
    return 'system'
  }
}

const store = createStore<Theme>(read())
export const useTheme = store.use

export function setTheme(theme: Theme) {
  store.set(theme)
  if (theme === 'system') delete document.documentElement.dataset.theme
  else document.documentElement.dataset.theme = theme
  try {
    if (theme === 'system') localStorage.removeItem('theme')
    else localStorage.setItem('theme', theme)
  } catch {
    // Storage blocked: the choice lasts until the page closes.
  }
}
