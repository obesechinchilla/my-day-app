import { addDays, formatDay, formatLongDay, type Day } from '@/shared/lib/dates'
import { IconButton } from './Button'
import { ChevronLeftIcon, ChevronRightIcon } from './icons'

interface DaySwitcherProps {
  day: Day
  today: Day
  /** Last day that can be opened. */
  max?: Day
  onChange: (day: Day) => void
}

export function DaySwitcher({ day, today, max, onChange }: DaySwitcherProps) {
  return (
    <div role="group" aria-label="Dia" className="mb-4 flex items-center justify-between gap-2">
      <IconButton label="Dia anterior" icon={ChevronLeftIcon} onClick={() => onChange(addDays(day, -1))} className="bg-surface" />
      <h2 aria-live="polite" className="min-w-0 text-center">
        <span className="block text-lg leading-tight font-bold first-letter:uppercase">{formatDay(day, today)}</span>{' '}
        <span className="text-muted block text-sm">{formatLongDay(day)}</span>
      </h2>
      <IconButton
        label="Próximo dia"
        icon={ChevronRightIcon}
        disabled={max !== undefined && day >= max}
        onClick={() => onChange(addDays(day, 1))}
        className="bg-surface"
      />
    </div>
  )
}

/** Goes in the PageHeader; shown only away from today. */
export function BackToToday({ day, today, onChange }: Omit<DaySwitcherProps, 'max'>) {
  if (day === today) return null
  return (
    <button
      type="button"
      aria-label="Voltar para hoje"
      onClick={() => onChange(today)}
      className="bg-surface border-control min-h-11 rounded-full border px-5 font-semibold"
    >
      Hoje
    </button>
  )
}
