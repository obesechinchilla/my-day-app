import { useRef, type MouseEvent } from 'react'
import { flushSync } from 'react-dom'
import { addDays, formatDay, type Day } from '@/shared/lib/dates'
import { useToday } from '@/shared/lib/useToday'
import { TextField } from '@/shared/ui'

interface DayChoiceProps {
  /** Day of the screen, offered first. */
  day: Day
  /** As typed: may be incomplete while `other`. */
  value: string
  /** Any other day, in a date field. */
  other: boolean
  error: string | null
  onChange: (value: string, other: boolean) => void
}

const CHOICE = 'aria-pressed:bg-ink aria-pressed:text-canvas min-h-11 rounded-full px-1 text-sm font-semibold'

/** When to do a new task: this day, tomorrow or another one. */
export function DayChoice({ day, value, other, error, onChange }: DayChoiceProps) {
  const today = useToday()
  const field = useRef<HTMLInputElement>(null)
  /** Past midnight with the panel open, there are three: the day it was opened on, today and tomorrow. */
  const near = [...new Set([day, today, addDays(today, 1)])]

  function openField(event: MouseEvent) {
    // Drawn at once, so the calendar opens inside the tap.
    // Empty, so leaving the calendar without a choice never adds to a day already offered.
    flushSync(() => onChange(near.includes(value) ? '' : value, true))
    field.current?.focus()
    // With the keyboard, which gives clicks no count, the date is typed.
    if (event.detail === 0) return
    try {
      field.current?.showPicker()
    } catch {
      // Not every browser has it: the field is there to tap.
    }
  }

  return (
    <div className="mt-3">
      <div
        role="group"
        aria-label="Dia da tarefa"
        className="bg-surface grid grid-cols-[repeat(auto-fit,minmax(min(100%,5.5rem),1fr))] rounded-3xl p-1"
      >
        {near.map((d) => (
          <button key={d} type="button" aria-pressed={!other && value === d} className={CHOICE} onClick={() => onChange(d, false)}>
            {formatDay(d, today)}
          </button>
        ))}
        <button type="button" aria-pressed={other} className={CHOICE} onClick={openField}>
          Outro dia
        </button>
      </div>
      {other && (
        <TextField
          ref={field}
          type="date"
          label="Data"
          className="mt-3"
          min={today}
          value={value}
          error={error}
          onChange={(e) => onChange(e.target.value, true)}
        />
      )}
    </div>
  )
}
