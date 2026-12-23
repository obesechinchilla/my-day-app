import { useState } from 'react'
import type { Night } from '@/shared/db'
import { formatDay } from '@/shared/lib/dates'
import { formatMinutes, plural } from '@/shared/lib/text'
import { useLiveQuery } from '@/shared/lib/useLiveQuery'
import { useToday } from '@/shared/lib/useToday'
import { Button, ChevronRightIcon, EmptyState, PageHeader, PlusIcon } from '@/shared/ui'
import { average, averageTime, lastDays, listNights, minutesAsleep } from './data'
import { NightSheet } from './NightSheet'
import { SleepChart } from './SleepChart'

const RANGES = [7, 30, 90]
const PAGE = 14

export function Screen() {
  const today = useToday()
  const nights = useLiveQuery(listNights)
  const [range, setRange] = useState(7)
  const [limit, setLimit] = useState(PAGE)
  const [sheet, setSheet] = useState<{ night?: Night } | null>(null)
  if (!nights) return <PageHeader title="Sono" />

  const points = lastDays(nights, range, today)
  const mean = average(points)
  const count = points.filter((p) => p.minutes !== null).length
  const shown = nights.filter((n) => n.day >= points[0]!.day && n.day <= today)
  const usual = [
    ['Dormiu às', averageTime(shown.map((n) => n.bedTime))],
    ['Acordou às', averageTime(shown.map((n) => n.wakeTime))],
  ] as const

  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title="Sono" />
      <Button icon={PlusIcon} className="mb-4 min-h-14 w-full" onClick={() => setSheet({})}>
        Registrar noite
      </Button>
      {nights.length === 0 ? (
        <EmptyState title="Seu gráfico começa com a primeira noite">Diga a que horas dormiu e acordou. Cada dia vira uma bolinha, ligada à anterior.</EmptyState>
      ) : (
        <>
          <section aria-labelledby="sleep-chart" className="bg-surface rounded-card p-4">
            <h2 id="sleep-chart" className="sr-only">
              Gráfico
            </h2>
            <fieldset className="bg-canvas mb-4 grid grid-cols-3 rounded-full p-1">
              <legend className="sr-only">Período</legend>
              {RANGES.map((days) => (
                <label
                  key={days}
                  className="has-checked:bg-ink has-checked:text-canvas has-focus-visible:outline-planner-strong grid min-h-11 cursor-pointer place-items-center rounded-full text-center text-sm font-semibold has-focus-visible:outline-3"
                >
                  <input type="radio" name="sleep-range" className="sr-only" checked={range === days} onChange={() => setRange(days)} />
                  {days} dias
                </label>
              ))}
            </fieldset>
            {mean === null ? (
              <p className="text-muted py-8 text-center">Nenhuma noite registrada neste período.</p>
            ) : (
              <>
                <p className="text-muted text-sm">Média de {plural(count, 'noite', 'noites')}</p>
                <p className="text-sleep-ink mb-2 text-3xl font-extrabold tabular-nums">{formatMinutes(mean)}</p>
                <SleepChart points={points} />
                {count > 1 && (
                  <dl className="border-line mt-4 grid grid-cols-[repeat(auto-fit,minmax(min(100%,7rem),1fr))] gap-3 border-t pt-3">
                    {usual.map(
                      ([label, time]) =>
                        time && (
                          <div key={label}>
                            <dt className="text-muted text-sm">{label}, em média</dt>
                            <dd className="text-lg font-bold tabular-nums">{time}</dd>
                          </div>
                        ),
                    )}
                  </dl>
                )}
              </>
            )}
          </section>
          <section aria-labelledby="sleep-nights" className="mt-8">
            <h2 id="sleep-nights" className="mb-3 text-xl font-bold">
              Noites
            </h2>
            <ul className="bg-surface rounded-card divide-line divide-y">
              {nights.slice(0, limit).map((night) => (
                <li key={night.id}>
                  <button type="button" aria-haspopup="dialog" className="flex min-h-16 w-full items-center gap-3 px-4 py-2 text-left" onClick={() => setSheet({ night })}>
                    <span className="min-w-0 flex-1">
                      <span className="block font-semibold first-letter:uppercase">{formatDay(night.day, today)}</span>{' '}
                      <span className="text-muted block text-sm tabular-nums">
                        {night.bedTime} às {night.wakeTime}
                      </span>
                    </span>{' '}
                    <span className="text-sleep-ink shrink-0 font-bold tabular-nums">{formatMinutes(minutesAsleep(night) ?? 0)}</span>
                    <ChevronRightIcon size={18} />
                  </button>
                </li>
              ))}
            </ul>
            {nights.length > limit && (
              <Button variant="ghost" className="mt-2 w-full" onClick={() => setLimit(limit + PAGE)}>
                Ver mais
              </Button>
            )}
          </section>
        </>
      )}
      {sheet && <NightSheet night={sheet.night} last={nights[0]} onClose={() => setSheet(null)} />}
    </div>
  )
}
