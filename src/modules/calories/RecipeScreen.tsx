import { useState } from 'react'
import type { Recipe } from '@/shared/db'
import { Link, navigate } from '@/shared/lib/router'
import { isRepeatTap } from '@/shared/lib/tapGuard'
import { formatNumber, plural } from '@/shared/lib/text'
import { canKeepScreenOn, useScreenOn } from '@/shared/lib/useScreenOn'
import { useToday } from '@/shared/lib/useToday'
import { Button, PageHeader, PencilIcon, Sheet, showToast, TrashIcon } from '@/shared/ui'
import { BatchList } from './BatchList'
import { kcalByWeight } from './data'
import { showMealSaved } from './feedback'
import { PortionTotals } from './PortionTotals'
import { deleteRecipe, eatFromRecipe, MAX_SERVINGS, portionOf, prepareBatch } from './recipes'
import { addRecipesToShopping, formatGrams } from './shopping'
import { Stepper } from './Stepper'

export function RecipeScreen({ recipe }: { recipe: Recipe }) {
  const today = useToday()
  const [preparing, setPreparing] = useState(false)
  // Read with the hands in the dough.
  useScreenOn(true)

  async function eat() {
    if (isRepeatTap(`calories.eat-recipe:${recipe.id}`)) return
    const eaten = await eatFromRecipe(recipe, today)
    // Prepared before the recipe was changed: not the calories on this screen.
    const isOlder = eaten.kcal !== kcalByWeight(portionOf(recipe))
    showMealSaved(today, isOlder ? { ...eaten, name: `${eaten.name}, ${formatNumber(eaten.kcal)} kcal, da marmita pronta` } : eaten)
  }

  async function shop() {
    if (isRepeatTap(`calories.shop:${recipe.id}`)) return
    showToast('Ingredientes na lista de compras', { undo: await addRecipesToShopping([{ recipe, times: 1 }]) })
  }

  async function remove() {
    navigate('/calorias/receitas', { replace: true })
    const undo = await deleteRecipe(recipe.id)
    if (undo) showToast('Receita excluída', { undo })
  }

  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title={recipe.name} back="/calorias/receitas">
        <Link to={`/calorias/receitas/${recipe.id}/editar`} aria-label="Editar receita" className="-mr-2 grid size-11 shrink-0 place-items-center rounded-full">
          <PencilIcon size={22} />
        </Link>
      </PageHeader>
      <PortionTotals portion={portionOf(recipe)} ingredients={recipe.ingredients} />
      <div className="mt-3 grid gap-2">
        <Button onClick={() => setPreparing(true)}>Preparei marmitas</Button>
        <Button variant="secondary" onClick={eat}>
          Comi uma porção agora
        </Button>
        <Button variant="secondary" onClick={shop}>
          Pôr na lista de compras
        </Button>
      </div>
      <BatchList day={today} recipeId={recipe.id} />
      <section aria-labelledby="ingredients" className="mt-6">
        <h2 id="ingredients" className="mb-2 text-lg font-bold">
          Ingredientes
        </h2>
        <ul className="bg-surface rounded-card divide-line divide-y px-4">
          {recipe.ingredients.map((i) => (
            <li key={i.id} className="flex items-baseline justify-between gap-3 py-3">
              <span className="min-w-0 break-words">{i.name}</span>
              <span className="shrink-0 font-semibold tabular-nums">{formatGrams(i.grams)}</span>
            </li>
          ))}
        </ul>
        <p className="text-muted mt-2 text-sm">
          Rende {plural(recipe.servings, 'porção', 'porções')}
          {recipe.cookedGrams !== null && `, ${formatGrams(recipe.cookedGrams)} depois de pronto`}.
        </p>
      </section>
      {recipe.instructions && (
        <section aria-labelledby="instructions" className="mt-6">
          <h2 id="instructions" className="mb-2 text-lg font-bold">
            Modo de preparo
          </h2>
          <p className="leading-relaxed break-words whitespace-pre-wrap">{recipe.instructions}</p>
        </section>
      )}
      {canKeepScreenOn() && <p className="text-muted mt-6 text-sm">Com a receita aberta, a tela só apaga depois de 15 minutos sem toque.</p>}
      <Button variant="ghost" icon={TrashIcon} className="mt-6 w-full" onClick={remove}>
        Excluir receita
      </Button>
      {preparing && <PrepareSheet recipe={recipe} onClose={() => setPreparing(false)} />}
    </div>
  )
}

function PrepareSheet({ recipe, onClose }: { recipe: Recipe; onClose: () => void }) {
  const [servings, setServings] = useState(recipe.servings)
  const [saving, setSaving] = useState(false)

  async function save() {
    setSaving(true)
    try {
      const undo = await prepareBatch(recipe, servings)
      onClose()
      showToast(`${plural(servings, 'marmita pronta', 'marmitas prontas')}`, { undo })
    } finally {
      setSaving(false)
    }
  }

  return (
    <Sheet title="Preparei marmitas" onClose={onClose}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p>
          <span className="block font-semibold">Quantas porções?</span>
          <span className="text-muted text-sm tabular-nums">{formatNumber(kcalByWeight(portionOf(recipe)))} kcal cada</span>
        </p>
        <Stepper label="porções" value={servings} min={1} max={MAX_SERVINGS} onChange={setServings} />
      </div>
      <p className="text-muted mt-3 text-sm">Elas ficam em Marmitas prontas. A cada porção que você comer, o app registra a refeição e desconta uma.</p>
      <Button className="mt-4 w-full" disabled={saving} onClick={save}>
        Salvar
      </Button>
    </Sheet>
  )
}
