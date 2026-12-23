import { useState } from 'react'
import { addDays } from '@/shared/lib/dates'
import { useLiveQuery } from '@/shared/lib/useLiveQuery'
import { useHour, useToday } from '@/shared/lib/useToday'
import { ChevronRightIcon, SleepIcon } from '@/shared/ui'
import { listNights } from './data'
import { NightSheet } from './NightSheet'

/** Hours of the morning. Before that, many are still awake. */
const [FROM, UNTIL] = [4, 14]

/** In the morning, for who has been registering: the night just slept, before anything else. */
export function TodayPrompt() {
  const today = useToday()
  const hour = useHour()
  const nights = useLiveQuery(listNights)
  const [adding, setAdding] = useState(false)
  const last = nights?.[0]
  const isDue = last && last.day < today && last.day >= addDays(today, -7) && hour >= FROM && hour < UNTIL
  if (!isDue && !adding) return null
  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        className="bg-sleep text-sleep-ink rounded-card flex min-h-14 w-full items-center gap-3 px-4 py-2 text-left font-bold"
        onClick={() => setAdding(true)}
      >
        <SleepIcon size={22} />
        <span className="min-w-0 flex-1">Como foi a noite?</span>
        <ChevronRightIcon size={18} />
      </button>
      {adding && <NightSheet last={last} onClose={() => setAdding(false)} />}
    </>
  )
}
