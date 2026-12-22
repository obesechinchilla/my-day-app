import { IconButton, MinusIcon, PlusIcon } from '@/shared/ui'

interface StepperProps {
  /** What is counted, e.g. "porções". */
  label: string
  value: number
  min: number
  max: number
  onChange: (value: number) => void
}

export function Stepper({ label, value, min, max, onChange }: StepperProps) {
  return (
    <div role="group" aria-label={label} className="flex items-center gap-1">
      <IconButton label={`Menos ${label}`} icon={MinusIcon} disabled={value <= min} onClick={() => onChange(value - 1)} />
      <output className="min-w-8 text-center text-xl font-extrabold tabular-nums">{value}</output>
      <IconButton label={`Mais ${label}`} icon={PlusIcon} disabled={value >= max} onClick={() => onChange(value + 1)} />
    </div>
  )
}
