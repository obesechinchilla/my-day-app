import { liveQuery } from 'dexie'
import { useEffect, useState } from 'react'

/**
 * Runs a data function and re-runs it whenever the tables it read change.
 * Returns undefined until the first result, and while `key` changes.
 * `key` must contain every value the query depends on.
 */
export function useLiveQuery<T>(query: () => Promise<T>, key: string = ''): T | undefined {
  const [result, setResult] = useState<{ key: string; value: T }>()
  const [error, setError] = useState<unknown>()

  useEffect(() => {
    const sub = liveQuery(query).subscribe({
      next: (value) => setResult({ key, value }),
      error: setError,
    })
    return () => sub.unsubscribe()
    // `query` is usually an inline closure; `key` says when it really changed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])

  if (error) throw error
  return result?.key === key ? result.value : undefined
}
