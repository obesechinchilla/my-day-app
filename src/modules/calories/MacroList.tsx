import type { Macros } from '@/shared/db'
import { formatNumber } from '@/shared/lib/text'

const LABELS = [['carbs', 'Carboidratos'], ['protein', 'Proteínas'], ['fat', 'Gorduras']] as const

export function MacroList({ macros, label }: { macros: Macros; label: string }) {
  return (
    <dl aria-label={label} className="grid grid-cols-3 gap-2">
      {LABELS.map(([key, name]) => (
        <div key={key} className="min-w-0">
          <dt className="text-xs font-medium">{name}</dt>
          <dd className="font-bold tabular-nums">{formatNumber(macros[key])} g</dd>
        </div>
      ))}
    </dl>
  )
}
