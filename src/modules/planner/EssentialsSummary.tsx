import { useState } from 'react'
import { useLiveQuery } from '@/shared/lib/useLiveQuery'
import { useToday } from '@/shared/lib/useToday'
import { CheckIcon, PlusIcon } from '@/shared/ui'
import { EssentialSheet } from './EssentialSheet'
import { listEssentials, setEssentialDone } from './essentials'

/** The habits of today, to mark right on "Hoje". They keep their places: a second tap undoes the first. */
export function EssentialsSummary() {
  const today = useToday()
  const views = useLiveQuery(() => listEssentials(today), today)
  const [adding, setAdding] = useState(false)
  const count = views?.filter((v) => v.days.has(today)).length ?? 0
  return (
    <>
      {views ? (
        <>
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
            <p className="font-medium tabular-nums">
              {!views.length ? 'O básico de cada dia' : count === views.length ? 'Tudo feito por hoje!' : `${count} de ${views.length} hoje`}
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
          {views.length > 0 && (
            <ul aria-label="Hábitos de hoje" className="mt-1 -ml-2.5">
              {views.map(({ essential, days }) => {
                const done = days.has(today)
                return (
                  <li key={essential.id}>
                    {/* The whole line marks it, for a quick tap. */}
                    <button
                      type="button"
                      role="checkbox"
                      aria-checked={done}
                      className="group relative z-10 flex min-h-12 w-full items-center gap-1 rounded-xl text-left"
                      onClick={() => setEssentialDone(essential.id, today, !done)}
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
