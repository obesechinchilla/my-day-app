import { weekByModule } from '@/shared/gamification'
import type { XpEvent } from '@/shared/db'
import { addDays, dayToDate, weekStart, type Day } from '@/shared/lib/dates'
import { plural } from '@/shared/lib/text'
import { TONES } from '@/shared/ui'
import { MODULES } from './modules'

const NONE = Array.from({ length: 7 }, () => false)

/** One row for each module, one dot for each day with something registered. */
export function WeekByModule({ events, today }: { events: XpEvent[]; today: Day }) {
  const weeks = weekByModule(events, today)
  const days = Array.from({ length: 7 }, (_, i) => addDays(weekStart(today), i))
  const dots = 'grid shrink-0 grid-cols-7 gap-1'
  return (
    <section aria-labelledby="week-title">
      <h2 id="week-title" className="mb-2 text-xl font-bold">
        Esta semana
      </h2>
      <div className="bg-surface rounded-card max-w-md p-4">
        <div aria-hidden="true" className={`${dots} text-muted mb-1 ml-auto w-[11.5rem] max-w-full text-center text-xs font-semibold`}>
          {days.map((day) => (
            <span key={day} className={day === today ? 'text-ink font-extrabold' : ''}>
              {dayToDate(day).toLocaleDateString('pt-BR', { weekday: 'narrow' })}
            </span>
          ))}
        </div>
        <ul className="grid gap-1.5">
          {MODULES.map((m) => {
            const week = weeks[m.id] ?? NONE
            return (
              <li key={m.id} className="flex flex-wrap items-center justify-between gap-x-2">
                <span className="flex min-w-0 flex-1 items-center gap-2 font-semibold">
                  <m.icon size={20} className={TONES[m.tone].strongText} />
                  {m.shortName}
                  <span className="sr-only">: {plural(week.filter(Boolean).length, 'dia', 'dias')} com registro</span>
                </span>
                <span aria-hidden="true" className={`${dots} ml-auto w-[11.5rem] max-w-full`}>
                  {week.map((isActive, i) => (
                    <span key={days[i]} className={`mx-auto aspect-square w-full max-w-5 rounded-full ${isActive ? TONES[m.tone].strong : 'bg-canvas'}`} />
                  ))}
                </span>
              </li>
            )
          })}
        </ul>
      </div>
    </section>
  )
}
