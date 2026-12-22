import { useCallback, useEffect, useRef, useState } from 'react'

const PREFIX = 'draft:'

/** Drafts that did not fit in the storage. What is stored for them is older. */
const unwritten = new Map<string, unknown>()

function read<T>(key: string): T | undefined {
  if (unwritten.has(key)) return unwritten.get(key) as T
  try {
    const raw = localStorage.getItem(PREFIX + key)
    return raw === null ? undefined : (JSON.parse(raw) as T)
  } catch {
    return undefined
  }
}

/** Forgets a draft from outside the component that writes it. */
export function forgetDraft(key: string) {
  unwritten.delete(key)
  try {
    localStorage.removeItem(PREFIX + key)
  } catch {
    // Storage blocked: there are no drafts either.
  }
}

/** What is on screen for each key. An undo made by a screen already closed reaches the one opened after it. */
const open = new Map<string, Set<(value: unknown) => void>>()
const show = (key: string, value: unknown) => open.get(key)?.forEach((set) => set(value))

/**
 * State that survives closing the app. Written synchronously on each change,
 * so nothing is lost if the phone kills the page. Call `clear` after saving.
 * To change it later, e.g. in an undo, pass a function: it gets the draft of that moment.
 * `key` must be stable while the component is mounted (use a React `key` to switch records).
 */
export function useDraft<T>(key: string, initial: T) {
  const [value, setValue] = useState<T>(() => read<T>(key) ?? initial)

  /** For later changes when there is no draft yet. */
  const latest = useRef(value)

  useEffect(() => {
    const set = (next: unknown) => {
      latest.current = next as T
      setValue(next as T)
    }
    const sets = open.get(key) ?? new Set()
    open.set(key, sets.add(set))
    return () => {
      sets.delete(set)
      if (!sets.size) open.delete(key)
    }
  }, [key])

  const update = useCallback(
    (change: T | ((current: T) => T)) => {
      const next = typeof change === 'function' ? (change as (current: T) => T)(read<T>(key) ?? latest.current) : change
      latest.current = next
      setValue(next)
      show(key, next)
      try {
        localStorage.setItem(PREFIX + key, JSON.stringify(next))
        unwritten.delete(key)
      } catch {
        unwritten.set(key, next)
      }
    },
    [key],
  )

  const clear = useCallback(
    (reset: T) => {
      latest.current = reset
      setValue(reset)
      show(key, reset)
      forgetDraft(key)
    },
    [key],
  )

  return [value, update, clear] as const
}
