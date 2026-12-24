import { useState } from 'react'
import type { WaterEntry } from '@/shared/db'
import type { Day } from '@/shared/lib/dates'
import { formatNumber, plural } from '@/shared/lib/text'
import { isTapOnNextRow } from '@/shared/lib/tapGuard'
import { useLiveQuery } from '@/shared/lib/useLiveQuery'
import { Button, IconButton, PencilIcon, showToast, TrashIcon, WaterIcon } from '@/shared/ui'
import { GoalSheet } from './GoalSheet'
import { registerWater } from './registerWater'
import { deleteWater, formatWater, getWaterGoal, listWater, MAX_WATER_GOAL_ML, MIN_WATER_GOAL_ML, parseWaterGoal, setWaterGoal, totalWater, WATER_PORTIONS } from './water'
import { WaterBottle } from './WaterBottle'
import { WaterSheet } from './WaterSheet'

export function WaterSection({ day }: { day: Day }) {
  const entries = useLiveQuery(() => listWater(day), day)
  const goal = useLiveQuery(getWaterGoal)
  /** The day the panel was opened on, so it stays the same after midnight. */
  const [asking, setAsking] = useState<Day | null>(null)
  const [editingGoal, setEditingGoal] = useState(false)
  const total = totalWater(entries ?? [])

  async function remove(entry: WaterEntry) {
    const undo = await deleteWater(entry.id)
    if (undo) showToast('Registro de água excluído', { undo })
  }

  return (
    <section aria-labelledby="day-water" className="bg-surface rounded-card mt-3 p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 id="day-water" className="flex items-center gap-2 text-lg font-bold">
          <WaterIcon size={20} />
          Água
        </h2>
        <div className="flex items-center gap-1">
          <p className="text-right tabular-nums">
            <span className="text-2xl font-extrabold">{entries && formatWater(total)}</span>
            {goal && <span className="text-muted font-medium"> de {formatWater(goal)}</span>}
          </p>
          {goal && <IconButton label="Editar meta de água" icon={PencilIcon} className="-mr-2" onClick={() => setEditingGoal(true)} />}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
        {entries && goal !== undefined ? (
          <WaterBottle key={day} total={total} goal={goal} className="h-42 w-24 shrink-0" />
        ) : (
          <div aria-hidden="true" className="h-42 w-24 shrink-0" />
        )}
        <div className="grid min-w-0 grow basis-28 gap-2">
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
      </div>
      <Button variant="secondary" className="mt-3 w-full" onClick={() => setAsking(day)}>
        Outra quantidade
      </Button>
      {goal === null && (
        <Button variant="ghost" className="mt-1 w-full" onClick={() => setEditingGoal(true)}>
          Definir meta de água
        </Button>
      )}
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
                  onClick={(e) => {
                    if (!isTapOnNextRow(entry.id, e.currentTarget.closest('ul, ol'), e.timeStamp)) void remove(entry)
                  }}
                />
              </li>
            ))}
          </ul>
        </details>
      )}
      {editingGoal && (
        <GoalSheet
          draftKey="calories.waterGoal"
          title="Meta diária de água"
          label="Meta (ml)"
          goal={goal ?? null}
          parse={parseWaterGoal}
          invalidMessage={`Digite em ml, de ${MIN_WATER_GOAL_ML} a ${formatNumber(MAX_WATER_GOAL_ML)}. Ex.: 2000 para 2 litros.`}
          save={setWaterGoal}
          onClose={() => setEditingGoal(false)}
        />
      )}
      {asking && <WaterSheet day={asking} onClose={() => setAsking(null)} />}
    </section>
  )
}
