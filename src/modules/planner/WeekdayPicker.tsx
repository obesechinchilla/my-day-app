import { EVERY_DAY, sameDays, WEEKDAYS, WORK_DAYS } from './repeats'

const QUICK = [
  { label: 'Todo dia', days: EVERY_DAY },
  { label: 'Dias úteis', days: WORK_DAYS },
]
const color = (on: boolean) => (on ? 'bg-planner-strong text-on-strong border-transparent' : 'bg-surface border-control')

/** Seven toggles in one row; below 360px they need two rows to keep 44px each. */
export function WeekdayPicker({ value, onChange }: { value: number[]; onChange: (weekdays: number[]) => void }) {
  return (
    <div role="group" aria-label="Repetir nos dias" className="grid gap-2">
      <div className="grid grid-cols-4 gap-0.5 min-[360px]:grid-cols-7">
        {WEEKDAYS.map((d) => {
          const on = value.includes(d.value)
          return (
            <button
              key={d.value}
              type="button"
              aria-label={d.name}
              aria-pressed={on}
              onClick={() => onChange(on ? value.filter((v) => v !== d.value) : [...value, d.value])}
              className={`min-h-11 min-w-11 rounded-xl border font-semibold ${color(on)}`}
            >
              {d.letter}
            </button>
          )
        })}
      </div>
      <div className="flex gap-2">
        {QUICK.map(({ label, days }) => {
          const on = sameDays(value, days)
          return (
            <button
              key={label}
              type="button"
              aria-pressed={on}
              onClick={() => onChange(on ? [] : days)}
              className={`min-h-11 rounded-full border px-4 text-sm font-semibold ${color(on)}`}
            >
              {label}
            </button>
          )
        })}
      </div>
    </div>
  )
}
