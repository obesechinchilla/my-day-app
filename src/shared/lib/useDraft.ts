import { useCallback, useState } from 'react'

const PREFIX = 'draft:'

function read<T>(key: string): T | undefined {
  try {
    const raw = localStorage.getItem(PREFIX + key)
    return raw === null ? undefined : (JSON.parse(raw) as T)
  } catch {
    return undefined
  }
}

/** Forgets a draft from outside the component that writes it. */
export function forgetDraft(key: string) {
  try {
    localStorage.removeItem(PREFIX + key)
  } catch {
    // Storage blocked: there are no drafts either.
  }
}

/**
 * State that survives closing the app. Written synchronously on each change,
 * so nothing is lost if the phone kills the page. Call `clear` after saving.
 * `key` must be stable while the component is mounted (use a React `key` to switch records).
 */
export function useDraft<T>(key: string, initial: T) {
  const [value, setValue] = useState<T>(() => read<T>(key) ?? initial)

  const update = useCallback(
    (next: T) => {
      setValue(next)
      try {
        localStorage.setItem(PREFIX + key, JSON.stringify(next))
      } catch {
        // Storage full or blocked: keep working in memory.
      }
    },
    [key],
  )

  const clear = useCallback(
    (reset: T) => {
      setValue(reset)
      forgetDraft(key)
    },
    [key],
  )

  return [value, update, clear] as const
}
