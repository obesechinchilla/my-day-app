import type { ReactNode } from 'react'

interface SwitchProps {
  label: ReactNode
  hint?: ReactNode
  checked: boolean
  onChange: (on: boolean) => unknown
}

export function Switch({ label, hint, checked, onChange }: SwitchProps) {
  return (
    <label className="flex min-h-12 cursor-pointer items-center justify-between gap-4 py-1">
      <span className="min-w-0">
        <span className="block font-semibold">{label}</span>
        {hint && <span className="text-muted block text-sm">{hint}</span>}
      </span>
      <input
        type="checkbox"
        role="switch"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="border-control bg-canvas before:bg-control checked:bg-ink checked:before:bg-canvas h-8 w-14 shrink-0 cursor-pointer appearance-none rounded-full border p-1 before:block before:size-5.5 before:rounded-full before:transition-transform checked:before:translate-x-6"
      />
    </label>
  )
}
