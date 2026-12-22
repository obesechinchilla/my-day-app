import { useMemo } from 'react'
import { useLiveQuery } from '@/shared/lib/useLiveQuery'
import { useToday } from '@/shared/lib/useToday'
import { listEvents } from './events'
import { computeProgress } from './progress'

/** Current progress plus the events behind it; undefined while loading. */
export function useProgress() {
  const today = useToday()
  const events = useLiveQuery(listEvents)
  return useMemo(() => events && { events, progress: computeProgress(events, today) }, [events, today])
}
