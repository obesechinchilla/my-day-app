import type { Progress } from '@/shared/gamification'
import { addDays, dayToDate, weekStart, type Day } from '@/shared/lib/dates'
import { CheckIcon } from '@/shared/ui'

const LETTERS = ['S', 'T', 'Q', 'Q', 'S', 'S', 'D']

/** This week, Monday to Sunday, on the dark block. */
export function WeekDots({ progress, today }: { progress: Progress; today: Day }) {
  const active = new Set(progress.activeDays)
  const monday = weekStart(today)
  return (
    <ol className="grid grid-cols-7 gap-1" aria-label="Esta semana">
      {LETTERS.map((letter, i) => {
        const day = addDays(monday, i)
        const done = active.has(day)
        const name = dayToDate(day).toLocaleDateString('pt-BR', { weekday: 'long' })
        return (
          <li key={day} className="flex flex-col items-center gap-1">
            <span aria-hidden="true" className={`text-xs font-semibold ${day === today ? 'text-hero-ink' : 'text-hero-muted'}`}>
              {letter}
            </span>
            <span
              aria-hidden="true"
              className={`grid aspect-square w-full max-w-7 place-items-center rounded-full ${
                done ? 'bg-hero-accent text-hero' : day === today ? 'border-hero-accent border-2' : 'border-hero-muted/50 border'
              }`}
            >
              {done && <CheckIcon size={16} />}
            </span>
            <span className="sr-only">
              {name}: {done ? 'com registro' : day > today ? 'ainda não chegou' : 'sem registro'}
            </span>
          </li>
        )
      })}
    </ol>
  )
}
