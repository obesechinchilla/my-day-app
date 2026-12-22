import { formatDay, type Day } from '@/shared/lib/dates'
import { formatNumber, plural } from '@/shared/lib/text'
import { useLiveQuery } from '@/shared/lib/useLiveQuery'
import { useToday } from '@/shared/lib/useToday'
import { Button, CloseIcon, IconButton, showToast } from '@/shared/ui'
import { deleteMeal, kcalByWeight } from './data'
import { eatFromBatch, finishBatch, openBatches, type OpenBatch } from './recipes'

async function eat(batch: OpenBatch, day: Day) {
  const eaten = await eatFromBatch(batch.id, day)
  if (!eaten) return
  showToast(`Registrado: ${batch.name}. ${eaten.left ? `Restam ${eaten.left}` : 'Era a última porção'}`, { undo: () => deleteMeal(eaten.mealId) })
}

async function close(batch: OpenBatch) {
  showToast(`${batch.name} saiu da lista`, { undo: await finishBatch(batch.id) })
}

/** Portions ready to eat. With `recipeId`, only that recipe's. */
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
                  {batch.day === today ? 'hoje' : `em ${formatDay(batch.day, today).toLowerCase()}`}
                </p>
              </div>
              <IconButton label={`Tirar ${batch.name} da lista`} icon={CloseIcon} className="-mt-2 -mr-2" onClick={() => close(batch)} />
            </div>
            <Button variant="secondary" className="mt-3 w-full" aria-label={`Comi uma porção de ${batch.name}`} onClick={() => eat(batch, day)}>
              Comi uma porção
            </Button>
          </li>
        ))}
      </ul>
    </section>
  )
}
