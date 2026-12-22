import { useState } from 'react'
import type { WaterEntry } from '@/shared/db'
import type { Day } from '@/shared/lib/dates'
import { plural } from '@/shared/lib/text'
import { useLiveQuery } from '@/shared/lib/useLiveQuery'
import { Button, IconButton, showToast, TrashIcon, WaterIcon } from '@/shared/ui'
import { registerWater } from './registerWater'
import { deleteWater, formatWater, listWater, totalWater, WATER_PORTIONS } from './water'
import { WaterSheet } from './WaterSheet'

export function WaterSection({ day }: { day: Day }) {
  const entries = useLiveQuery(() => listWater(day), day)
  const [asking, setAsking] = useState(false)

  async function remove(entry: WaterEntry) {
    const undo = await deleteWater(entry.id)
    showToast('Registro de água excluído', { undo })
  }

  return (
    <section aria-labelledby="day-water" className="bg-surface rounded-card mt-3 p-4">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 id="day-water" className="flex items-center gap-2 text-lg font-bold">
          <WaterIcon size={20} />
          Água
        </h2>
        <p className="text-2xl font-extrabold tabular-nums">{entries && formatWater(totalWater(entries))}</p>
      </div>
      <div className="grid grid-cols-3 gap-2">
        {WATER_PORTIONS.map((ml) => (
          <button
            key={ml}
            type="button"
            aria-label={`Registrar ${formatWater(ml)} de água`}
            className="bg-canvas min-h-12 rounded-2xl font-semibold tabular-nums transition-transform active:scale-[0.98]"
            onClick={() => registerWater(day, ml)}
          >
            +{formatWater(ml)}
          </button>
        ))}
      </div>
      <Button variant="secondary" className="mt-2 w-full" onClick={() => setAsking(true)}>
        Outra quantidade
      </Button>
      {!!entries?.length && (
        <details className="mt-2">
          <summary className="flex min-h-11 cursor-pointer items-center font-semibold underline underline-offset-4">
            Ver {plural(entries.length, 'registro', 'registros')}
          </summary>
          <ul>
            {entries.map((entry) => (
              <li key={entry.id} className="flex items-center gap-3">
                <span className="text-muted text-sm tabular-nums">{entry.time}</span>
                <span className="flex-1 font-medium tabular-nums">{formatWater(entry.ml)}</span>
                <IconButton
                  label={`Excluir ${formatWater(entry.ml)} das ${entry.time}`}
                  icon={TrashIcon}
                  className="-mr-2"
                  onClick={() => remove(entry)}
                />
              </li>
            ))}
          </ul>
        </details>
      )}
      {asking && <WaterSheet day={day} onClose={() => setAsking(false)} />}
    </section>
  )
}
