import { useState } from 'react'
import { formatMinutes } from '@/shared/lib/text'
import { useLiveQuery } from '@/shared/lib/useLiveQuery'
import { useToday } from '@/shared/lib/useToday'
import { Button, PlusIcon } from '@/shared/ui'
import { lastDays, listNights, minutesAsleep } from './data'
import { NightSheet } from './NightSheet'
import { SleepChart } from './SleepChart'

export function TodaySummary() {
  const today = useToday()
  const nights = useLiveQuery(listNights)
  const [adding, setAdding] = useState(false)
  if (!nights) return <div className="h-12" aria-hidden="true" />
  const lastNight = nights.find((n) => n.day === today)
  const points = lastDays(nights, 7, today)
  return (
    <>
      {lastNight ? (
        <p className="text-sleep-ink">
          <span className="block text-sm font-medium">Esta noite</span>
          <span className="block text-2xl leading-tight font-bold tabular-nums">{formatMinutes(minutesAsleep(lastNight) ?? 0)}</span>
        </p>
      ) : (
        <Button icon={PlusIcon} className="relative z-10 w-full" onClick={() => setAdding(true)}>
          Registrar noite
        </Button>
      )}
      {points.some((p) => p.minutes !== null) && (
        <div className="bg-surface mt-3 rounded-2xl p-2">
          <SleepChart points={points} height={150} />
        </div>
      )}
      {adding && <NightSheet last={nights[0]} onClose={() => setAdding(false)} />}
    </>
  )
}
