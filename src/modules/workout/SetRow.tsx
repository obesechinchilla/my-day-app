import { useState } from 'react'
import type { SessionSet } from '@/shared/db'
import { CheckIcon, showFailedSave, showToast, TextField } from '@/shared/ui'
import { parseLoad, parseReps, parseRir, toInput } from './data'
import { SET_COLUMNS } from './setColumns'

interface SetRowProps {
  set: SessionSet
  number: number
  exerciseName: string
  onChange: (patch: Partial<SessionSet>) => Promise<void>
  onLoadLeft: () => void
}

export function SetRow({ set, number, exerciseName, onChange, onLoadLeft }: SetRowProps) {
  const description = `série ${number} de ${exerciseName}`
  return (
    <li className={SET_COLUMNS}>
      <span aria-hidden="true" className="text-muted text-center font-semibold tabular-nums">
        {number}
      </span>
      <NumberField
        label={`Carga em kg, ${description}`}
        inputMode="decimal"
        value={set.load}
        parse={parseLoad}
        onChange={(load) => onChange({ load })}
        onLeave={onLoadLeft}
      />
      <NumberField
        label={`Repetições, ${description}`}
        inputMode="numeric"
        value={set.reps}
        parse={parseReps}
        onChange={(reps) => onChange({ reps })}
      />
      <NumberField
        label={`Repetições em reserva, ${description}`}
        inputMode="numeric"
        value={set.rir}
        parse={parseRir}
        onChange={(rir) => onChange({ rir })}
      />
      <button
        type="button"
        aria-pressed={set.done}
        aria-label={`Feita, ${description}`}
        onClick={() => onChange({ done: !set.done })}
        className={`grid h-12 w-full place-items-center rounded-xl border transition-transform active:scale-95 ${
          set.done ? 'bg-workout-strong text-on-strong border-transparent' : 'border-control text-muted'
        }`}
      >
        <CheckIcon size={26} />
      </button>
    </li>
  )
}

interface NumberFieldProps {
  label: string
  inputMode: 'decimal' | 'numeric'
  value: number | null
  parse: (text: string) => number | null | undefined
  onChange: (value: number | null) => Promise<void>
  onLeave?: () => void
}

/** Shows the text as typed, saving each valid value, until the field is left and the value is saved. Then shows what is saved. */
function NumberField({ label, inputMode, value, parse, onChange, onLeave }: NumberFieldProps) {
  const [typed, setTyped] = useState<string | null>(null)
  const [isFocused, setIsFocused] = useState(false)
  /** The last save failed: what was typed is not in the workout, so it must not look like it is. */
  const [hasFailed, setHasFailed] = useState(false)
  if (!isFocused && typed !== null && (hasFailed || parse(typed) === value)) setTyped(null)
  const text = typed ?? toInput(value)
  return (
    <TextField
      label={label}
      hideLabel
      className="[&_input]:px-1.5 [&_input]:text-center"
      inputMode={inputMode}
      enterKeyHint="done"
      value={text}
      aria-invalid={parse(text) === undefined || undefined}
      onFocus={() => setIsFocused(true)}
      onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
      onBlur={() => {
        setIsFocused(false)
        if (parse(text) === undefined) {
          setTyped(null)
          // Not below the field: the row would grow and move the button about to be tapped.
          showToast(value === null ? 'Número inválido' : `Número inválido. Ficou ${toInput(value)}.`)
        }
        onLeave?.()
      }}
      onChange={(e) => {
        setTyped(e.target.value)
        const next = parse(e.target.value)
        setHasFailed(false)
        if (next === undefined) return
        onChange(next).catch(() => {
          setHasFailed(true)
          showFailedSave()
        })
      }}
    />
  )
}
