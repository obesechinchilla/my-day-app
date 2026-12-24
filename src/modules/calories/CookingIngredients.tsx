import { useState, type FormEvent } from 'react'
import type { Recipe } from '@/shared/db'
import { formatNumber, plural } from '@/shared/lib/text'
import { useDraft } from '@/shared/lib/useDraft'
import { Button, CheckIcon, IconButton, keepFocus, MinusIcon, PlusIcon, Sheet, showToast, TextField } from '@/shared/ui'
import { canStep, scaledPortion, scaleRecipe, stepTimes, timesFor, type useCooking } from './cooking'
import { parseGrams } from './data'
import { MAX_RECIPE_GRAMS } from './recipes'
import { formatGrams } from './shopping'

/** "10 porções", or "7 porções de 91 g" when each is not like in the recipe. */
function portionsText(recipe: Recipe, times: number): string {
  const { servings } = scaleRecipe(recipe, times)
  const isEven = Math.abs(recipe.servings * times - servings) < 0.05
  return `${plural(servings, 'porção', 'porções')}${isEven ? '' : ` de ${formatGrams(scaledPortion(recipe, times).grams)}`}`
}

/** Ingredients for the amount being made, to mark as they go in the bowl. */
export function CookingIngredients({ recipe, cooking }: { recipe: Recipe; cooking: ReturnType<typeof useCooking> }) {
  const [weighing, setWeighing] = useState(false)
  const { times, added, hasStarted, change, restart } = cooking
  const scaled = scaleRecipe(recipe, times)
  return (
    <section aria-labelledby="ingredients" className="mt-6">
      <h2 id="ingredients" className="mb-2 text-lg font-bold">
        Ingredientes
      </h2>
      <div role="group" aria-label="Quantidade da receita" className="bg-surface rounded-card mb-2 py-2 pr-2 pl-4">
        <div className="flex flex-wrap items-center justify-between gap-1">
          <p role="status" className="min-w-0 grow basis-40">
            <span className="block text-xl leading-tight font-extrabold tabular-nums">{formatNumber(times)}× a receita</span>{' '}
            <span className="text-muted block text-sm">
              {portionsText(recipe, times)}
              {scaled.cookedGrams !== null && `, ${formatGrams(scaled.cookedGrams)} depois de pronto`}
            </span>
          </p>
          <div className="flex gap-1">
            <IconButton label="Fazer menos" icon={MinusIcon} disabled={!canStep(times, -1)} onClick={() => change({ times: stepTimes(times, -1) })} />
            <IconButton label="Fazer mais" icon={PlusIcon} disabled={!canStep(times, 1)} onClick={() => change({ times: stepTimes(times, 1) })} />
          </div>
        </div>
        <div className="-ml-3 flex flex-wrap gap-x-2">
          <Button variant="ghost" className="min-h-11! px-3! text-sm" aria-haspopup="dialog" onClick={() => setWeighing(true)}>
            Calcular pelo peso que tenho
          </Button>
          {hasStarted && (
            <Button
              variant="ghost"
              className="min-h-11! px-3! text-sm"
              onClick={() => {
                showToast('Receita de volta ao original', { undo: restart() })
                keepFocus()
              }}
            >
              Recomeçar
            </Button>
          )}
        </div>
      </div>
      <ul className="bg-surface rounded-card divide-line divide-y pr-4 pl-1.5">
        {scaled.ingredients.map(({ id, name, grams }) => {
          const isAdded = added.includes(id)
          return (
            <li key={id}>
              {/* The whole line marks it: hands are busy or dirty. */}
              <button
                type="button"
                role="checkbox"
                aria-checked={isAdded}
                className="group flex min-h-13 w-full items-center gap-1 text-left"
                onClick={() => change({ added: isAdded ? added.filter((i) => i !== id) : [...added, id] })}
              >
                <span className="grid size-11 shrink-0 place-items-center">
                  <span
                    className={`border-calories-strong grid size-7 place-items-center rounded-full border-2 transition-transform group-active:scale-90 ${isAdded ? 'bg-calories-strong text-on-strong' : ''}`}
                  >
                    {isAdded && <CheckIcon size={18} />}
                  </span>
                </span>
                {/* With large text, the weight goes below the name. */}
                <span className={`flex min-w-0 flex-1 flex-wrap items-baseline justify-between gap-x-3 py-2 ${isAdded ? 'text-muted' : ''}`}>
                  <span className={`min-w-0 grow basis-28 break-words ${isAdded ? 'line-through' : ''}`}>{name}</span>{' '}
                  <span className="font-semibold tabular-nums">{formatGrams(grams)}</span>
                </span>
              </button>
            </li>
          )
        })}
      </ul>
      {weighing && (
        <WeightSheet
          recipe={recipe}
          onClose={() => setWeighing(false)}
          onChoose={(chosen) => {
            change({ times: chosen })
            setWeighing(false)
          }}
        />
      )}
    </section>
  )
}

/** The amount that uses up what there is of one ingredient, e.g. the tray of chicken. */
function WeightSheet({ recipe, onClose, onChoose }: { recipe: Recipe; onClose: () => void; onChoose: (times: number) => void }) {
  // What there is a fixed amount of is nearly always the main ingredient.
  const heaviest = recipe.ingredients.reduce((a, b) => (b.grams > a.grams ? b : a))
  const initial = { id: heaviest.id, grams: '' }
  const [draft, setDraft, clearDraft] = useDraft(`calories.cooking-weight.${recipe.id}`, initial)
  const [error, setError] = useState<string | null>(null)
  const ingredient = recipe.ingredients.find((i) => i.id === draft.id) ?? heaviest
  const grams = parseGrams(draft.grams, MAX_RECIPE_GRAMS)
  const times = grams === null ? null : timesFor(ingredient, grams)

  function submit(event: FormEvent) {
    event.preventDefault()
    if (times === null) return setError(grams === null ? 'Digite o peso em gramas. Ex.: 700' : 'Muito longe da receita, que usa ' + formatGrams(ingredient.grams) + '.')
    clearDraft(initial)
    onChoose(times)
  }

  return (
    <Sheet title="Calcular pelo peso" onClose={onClose}>
      <form onSubmit={submit} noValidate className="grid gap-4">
        <label className="block">
          <span className="mb-1.5 block text-sm font-semibold">Ingrediente</span>
          <select
            value={ingredient.id}
            onChange={(e) => {
              setDraft({ ...draft, id: e.target.value })
              setError(null)
            }}
            className="border-control bg-surface text-ink h-12 w-full rounded-xl border px-3.5 text-base"
          >
            {recipe.ingredients.map((i) => (
              <option key={i.id} value={i.id}>
                {i.name}, {formatGrams(i.grams)} na receita
              </option>
            ))}
          </select>
        </label>
        <TextField
          label="Quanto você tem (g)"
          inputMode="decimal"
          enterKeyHint="done"
          data-autofocus
          value={draft.grams}
          error={error}
          onChange={(e) => {
            setDraft({ ...draft, id: ingredient.id, grams: e.target.value })
            setError(null)
          }}
        />
        <p role="status" className="min-h-6 font-medium tabular-nums">
          {times !== null && `${formatNumber(times)}× a receita, ${portionsText(recipe, times)}`}
        </p>
        <Button type="submit">Usar esta quantidade</Button>
      </form>
    </Sheet>
  )
}
