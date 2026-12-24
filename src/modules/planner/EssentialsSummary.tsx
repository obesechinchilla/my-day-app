import { useState } from 'react'
import { addDays, type Day } from '@/shared/lib/dates'
import { useDraft } from '@/shared/lib/useDraft'
import { useLiveQuery } from '@/shared/lib/useLiveQuery'
import { useHour, useToday } from '@/shared/lib/useToday'
import { CheckIcon, PlusIcon } from '@/shared/ui'
import { EssentialSheet } from './EssentialSheet'
import { listEssentials, setEssentialDone } from './essentials'

/** Until this hour, the day before is still going on for who did not sleep yet. */
const NIGHT_UNTIL = 4

/** The habits of the day, to mark right on "Hoje". They keep their places: a second tap undoes the first. */
export function EssentialsSummary() {
  const today = useToday()
  const isNight = useHour() < NIGHT_UNTIL
  /** Chosen after midnight, when the habits of the evening before are still offered first. Holds for that night, also after leaving the screen. */
  const [chosen, setChosen] = useDraft<Day | null>('planner.essentialsDay', null)
  const yesterday = addDays(today, -1)
  const day = isNight && chosen !== today ? yesterday : today
  const dayName = day === today ? 'hoje' : 'ontem'
  const views = useLiveQuery(() => listEssentials(today), today)
  const [adding, setAdding] = useState(false)
  const count = views?.filter((v) => v.days.has(day)).length ?? 0
  return (
    <>
      {views ? (
        <>
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
            <p className="font-medium tabular-nums">
              {!views.length ? 'O básico de cada dia' : count === views.length ? (day === today ? 'Tudo feito por hoje!' : 'Tudo feito ontem!') : `${count} de ${views.length} ${dayName}`}
            </p>
            <button
              type="button"
              aria-label="Adicionar hábito essencial"
              aria-haspopup="dialog"
              className="bg-essentials-strong text-on-strong relative z-10 flex min-h-12 shrink-0 items-center gap-1 rounded-full px-4 font-semibold transition-transform active:scale-[0.96]"
              onClick={() => setAdding(true)}
            >
              <PlusIcon size={18} />
              Hábito
            </button>
          </div>
          {isNight && views.length > 0 && (
            <div role="group" aria-label="Dia dos hábitos" className="bg-surface relative z-10 mt-2 grid grid-cols-[repeat(auto-fit,minmax(min(100%,5rem),1fr))] rounded-3xl p-1">
              {[yesterday, today].map((d) => (
                <button
                  key={d}
                  type="button"
                  aria-pressed={d === day}
                  className="aria-pressed:bg-essentials-strong aria-pressed:text-on-strong min-h-11 rounded-full px-1 text-sm font-semibold"
                  onClick={() => setChosen(d)}
                >
                  {d === today ? 'Hoje' : 'Ontem'}
                </button>
              ))}
            </div>
          )}
          {views.length > 0 && (
            <ul aria-label={`Hábitos de ${dayName}`} className="mt-1 -ml-2.5">
              {views.map(({ essential, days }) => {
                const done = days.has(day)
                return (
                  <li key={essential.id}>
                    {/* The whole line marks it, for a quick tap. */}
                    <button
                      type="button"
                      role="checkbox"
                      aria-checked={done}
                      className="group relative z-10 flex min-h-12 w-full items-center gap-1 rounded-xl text-left"
                      onClick={() => setEssentialDone(essential.id, day, !done)}
                    >
                      <span className="grid size-12 shrink-0 place-items-center">
                        <span
                          className={`border-essentials-strong grid size-7 place-items-center rounded-full border-2 transition-transform group-active:scale-90 ${done ? 'bg-essentials-strong text-on-strong' : ''}`}
                        >
                          {done && <CheckIcon size={18} />}
                        </span>
                      </span>
                      <span className={`min-w-0 flex-1 break-words ${done ? 'text-essentials-ink line-through' : ''}`}>{essential.name}</span>
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
        </>
      ) : (
        <div className="h-12" aria-hidden="true" />
      )}
      {adding && <EssentialSheet onClose={() => setAdding(false)} />}
    </>
  )
}
