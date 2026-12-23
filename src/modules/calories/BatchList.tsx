import type { Day } from '@/shared/lib/dates'
import { isRepeatTap } from '@/shared/lib/tapGuard'
import { formatNumber, plural } from '@/shared/lib/text'
import { isTapOnNextRow } from '@/shared/lib/tapGuard'
import { useLiveQuery } from '@/shared/lib/useLiveQuery'
import { useToday } from '@/shared/lib/useToday'
import { Button, CloseIcon, IconButton, showToast } from '@/shared/ui'
import { kcalByWeight } from './data'
import { onDay, showMealSaved } from './feedback'
import { eatFromBatch, finishBatch, openBatches, type OpenBatch } from './recipes'

async function eat(batch: OpenBatch, day: Day) {
  if (isRepeatTap(`calories.eat:${batch.id}`)) return
  const eaten = await eatFromBatch(batch.id, day)
  if (eaten) showMealSaved(day, eaten)
}

async function close(batch: OpenBatch) {
  const undo = await finishBatch(batch.id)
  if (undo) showToast(`${batch.name} saiu da lista`, { undo })
}

/** Portions ready to eat. With `recipeId`, only that recipe's, and its screen has the button to eat one. */
export function BatchList({ day, recipeId }: { day: Day; recipeId?: string }) {
  const today = useToday()
  const batches = useLiveQuery(openBatches)?.filter((b) => !recipeId || b.recipeId === recipeId)
  if (!batches?.length) return null
  return (
    <section aria-labelledby="batches" className="mt-3">
      <h2 id="batches" className="mb-2 text-lg font-bold">
        Marmitas prontas
      </h2>
      <ul className="grid gap-2">
        {batches.map((batch) => (
          <li key={batch.id} className="bg-surface rounded-2xl p-4">
            <div className="flex items-start gap-2">
              <div className="min-w-0 flex-1">
                <p className="font-semibold break-words">{batch.name}</p>
                <p className="text-muted text-sm tabular-nums">
                  {plural(batch.left, 'porção', 'porções')} de {formatNumber(kcalByWeight(batch.portion))} kcal, {batch.left === 1 ? 'feita' : 'feitas'}{' '}
                  {onDay(batch.day, today)}
                </p>
              </div>
              <IconButton
                label={`Tirar ${batch.name} da lista`}
                icon={CloseIcon}
                className="-mt-2 -mr-2"
                onClick={(e) => {
                  if (!isTapOnNextRow(batch.id, e.currentTarget.closest('ul, ol'), e.timeStamp)) void close(batch)
                }}
              />
            </div>
            {!recipeId && (
              <Button variant="secondary" className="mt-3 w-full" aria-label={`Comi uma porção de ${batch.name}`} onClick={() => eat(batch, day)}>
                Comi uma porção
              </Button>
            )}
          </li>
        ))}
      </ul>
    </section>
  )
}
