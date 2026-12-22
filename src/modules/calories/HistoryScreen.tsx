import { useState } from 'react'
import { formatDay } from '@/shared/lib/dates'
import { Link } from '@/shared/lib/router'
import { formatNumber } from '@/shared/lib/text'
import { useLiveQuery } from '@/shared/lib/useLiveQuery'
import { useToday } from '@/shared/lib/useToday'
import { Button, ChevronRightIcon, EmptyState, PageHeader } from '@/shared/ui'
import { dayHistory, type DayHistory } from './history'
import { formatWater } from './water'

const PAGE = 30

export function HistoryScreen() {
  const today = useToday()
  const [count, setCount] = useState(PAGE)
  const loaded = useLiveQuery(() => dayHistory(today, count), `${today} ${count}`)
  // Keeps the list on screen while more days load.
  const [shown, setShown] = useState<DayHistory>()
  if (loaded && loaded !== shown) setShown(loaded)
  const history = loaded ?? shown

  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title="Últimos dias" back="/calorias" />
      {history?.days.length === 0 && !history.hasMore && <EmptyState title="Nada registrado ainda" />}
      {history && history.averageKcal !== null && (
        <p className="mb-4 font-medium">
          Média dos dias com refeições: <span className="tabular-nums">{formatNumber(history.averageKcal)} kcal</span>
          <span className="text-muted block text-sm font-normal">Últimos {count} dias, sem contar hoje.</span>
        </p>
      )}
      {!!history?.days.length && (
        <ul className="bg-surface rounded-card divide-line divide-y">
          {history.days.map(({ day, kcal, waterMl }) => (
            <li key={day}>
              <Link to={day === today ? '/calorias' : `/calorias/${day}`} className="flex min-h-14 items-center gap-3 px-4 py-2">
                <span className="min-w-0 flex-1 first-letter:uppercase">{formatDay(day, today)}</span>
                <span className="text-right tabular-nums">
                  {kcal !== null && <span className="block font-bold">{formatNumber(kcal)} kcal</span>}
                  {waterMl > 0 && <span className="text-muted block text-sm">{formatWater(waterMl)} de água</span>}
                </span>
                <ChevronRightIcon size={18} />
              </Link>
            </li>
          ))}
        </ul>
      )}
      {history?.hasMore && (
        <Button variant="ghost" className="mt-2 w-full" onClick={() => setCount(count + PAGE)}>
          Ver mais
        </Button>
      )}
    </div>
  )
}
