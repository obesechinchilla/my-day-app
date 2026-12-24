import { useEffect, useRef, useState, type FormEvent } from 'react'
import { flushSync } from 'react-dom'
import type { Recipe, RecipeIngredient } from '@/shared/db'
import { newId } from '@/shared/lib/id'
import { leaveTo, navigate } from '@/shared/lib/router'
import { decimalText, formatNumber } from '@/shared/lib/text'
import { forgetDraft, useDraft } from '@/shared/lib/useDraft'
import { Button, clearToasts, PageHeader, PlusIcon, Sheet, showToast, TextArea, TextField, TrashIcon, UnsavedEdits } from '@/shared/ui'
import { kcalByWeight } from './data'
import { FoodSource, FoodSuggestions, goOnEnter, readWeight, WeightFields, type FoodError, type FoodText } from './FoodFields'
import { focusWeight } from './focusWeight'
import { PortionTotals } from './PortionTotals'
import { blankRecipe, draftPortion, MAX_RECIPE_GRAMS, saveRecipe, toRecipeDraft, type RecipeErrors } from './recipes'
import { formatGrams } from './shopping'

const ingredientDraftKey = (id: string) => `calories.ingredient.${id}`
/** Each recipe has its own, so an ingredient left half typed never shows up in another one. */
const newIngredientKey = (recipeId: string) => ingredientDraftKey(`new.${recipeId}`)

const EMPTY: FoodText = { name: '', grams: '', per100: '', macros: null }

/** Edits left unsaved in an ingredient end when its recipe is saved. */
const clearIngredientDrafts = (ingredients: RecipeIngredient[]) => ingredients.forEach(({ id }) => forgetDraft(ingredientDraftKey(id)))

export function RecipeEditor({ recipe }: { recipe?: Recipe }) {
  const [initial] = useState(() => (recipe ? toRecipeDraft(recipe) : blankRecipe()))
  const [draft, setDraft, clearDraft] = useDraft(`calories.recipe.${recipe?.id ?? 'new'}`, initial)
  const [errors, setErrors] = useState<RecipeErrors>({})
  const [sheet, setSheet] = useState<{ ingredient?: RecipeIngredient } | null>(null)
  /** Typed in the panel and not added. */
  const [unfinished] = useDraft<FoodText>(newIngredientKey(draft.id), EMPTY)
  const unfinishedName = unfinished.name.trim() || (unfinished.grams || unfinished.per100 ? 'um ingrediente' : '')
  const saving = useRef(false)
  const form = useRef<HTMLFormElement>(null)
  // The save button is far below the fields: without this, the errors would be out of sight.
  useEffect(() => {
    form.current?.querySelector<HTMLElement>('[aria-invalid="true"], [data-invalid]')?.focus()
  }, [errors])
  const portion = draftPortion(draft)
  const back = recipe ? `/calorias/receitas/${recipe.id}` : '/calorias/receitas'

  function change(patch: Partial<typeof draft>) {
    setDraft({ ...draft, ...patch })
    setErrors({})
  }

  async function save(event: FormEvent) {
    event.preventDefault()
    if (saving.current) return
    saving.current = true
    try {
      const found = await saveRecipe(draft)
      if (found) return setErrors(found)
      clearDraft(initial)
      clearIngredientDrafts(draft.ingredients)
      // An undo of this editor, tapped now, would bring back a draft of what was just saved.
      clearToasts()
      showToast(unfinishedName ? `Receita salva sem ${unfinishedName}, que não foi adicionado` : 'Receita salva')
      leaveTo(`/calorias/receitas/${draft.id}`)
    } finally {
      saving.current = false
    }
  }

  function discard() {
    clearDraft(initial)
    leaveTo(back)
    showToast('Alterações descartadas', { undo: () => {
      setDraft(draft)
      navigate(recipe ? `${back}/editar` : `${back}/nova`)
    } })
  }

  function addIngredient() {
    // Kept from now on, even empty: the ingredient left half typed is found by the id of this recipe.
    if (!recipe) setDraft(draft)
    setSheet({})
  }

  function putIngredient(ingredient: RecipeIngredient) {
    const known = draft.ingredients.some((i) => i.id === ingredient.id)
    change({ ingredients: known ? draft.ingredients.map((i) => (i.id === ingredient.id ? ingredient : i)) : [...draft.ingredients, ingredient] })
  }

  function removeIngredient(ingredient: RecipeIngredient) {
    const index = draft.ingredients.findIndex((i) => i.id === ingredient.id)
    change({ ingredients: draft.ingredients.filter((i) => i.id !== ingredient.id) })
    setSheet(null)
    showToast('Ingrediente tirado', {
      undo: () =>
        setDraft((now) => (now.ingredients.some((i) => i.id === ingredient.id) ? now : { ...now, ingredients: now.ingredients.toSpliced(index, 0, ingredient) })),
    })
  }

  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title={recipe ? 'Editar receita' : 'Nova receita'} back={back} />
      <form ref={form} onSubmit={save} className="grid gap-5" noValidate>
        <TextField
          label="Nome"
          placeholder="Ex.: Frango com arroz"
          enterKeyHint="done"
          value={draft.name}
          error={errors.name}
          onChange={(e) => change({ name: e.target.value })}
          onKeyDown={(e) => {
            if (e.key !== 'Enter') return
            // On the phone, Enter closes the keyboard; saving here would only show what is missing.
            e.preventDefault()
            e.currentTarget.blur()
          }}
        />
        <section aria-labelledby="recipe-ingredients">
          <h2 id="recipe-ingredients" className="mb-2 text-lg font-bold">
            Ingredientes
          </h2>
          {draft.ingredients.length > 0 && (
            <ul className="mb-2 grid gap-2">
              {draft.ingredients.map((i) => (
                <li key={i.id}>
                  <button
                    type="button"
                    className="bg-surface flex min-h-14 w-full items-center gap-3 rounded-2xl px-4 py-2 text-left"
                    onClick={() => setSheet({ ingredient: i })}
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block font-medium break-words">{i.name}</span>{' '}
                      <span className="text-muted block text-sm tabular-nums">{formatGrams(i.grams)}</span>
                    </span>{' '}
                    <span className="shrink-0 font-bold tabular-nums">{formatNumber(kcalByWeight(i))} kcal</span>{' '}
                    <span className="sr-only">Editar</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          <Button
            variant="secondary"
            icon={PlusIcon}
            className="w-full"
            data-invalid={errors.ingredients ? true : undefined}
            aria-describedby={errors.ingredients ? 'recipe-ingredients-error' : undefined}
            onClick={addIngredient}
          >
            Adicionar ingrediente
          </Button>
          {unfinishedName && !sheet && (
            <p role="status" className="mt-1.5 text-sm">
              Falta adicionar {unfinishedName}: toque no botão acima para terminar.
            </p>
          )}
          {errors.ingredients && (
            <p id="recipe-ingredients-error" role="alert" className="text-danger mt-1.5 text-sm">
              {errors.ingredients}
            </p>
          )}
        </section>
        <div className="grid grid-cols-2 items-start gap-3">
          <TextField
            label="Porções"
            inputMode="numeric"
            enterKeyHint="done"
            value={draft.servings}
            error={errors.servings}
            onChange={(e) => change({ servings: e.target.value })}
          />
          <TextField
            label="Peso pronto (g)"
            hint="Opcional"
            inputMode="decimal"
            enterKeyHint="done"
            value={draft.cookedGrams}
            error={errors.cookedGrams}
            onChange={(e) => change({ cookedGrams: e.target.value })}
          />
        </div>
        <p className="text-muted -mt-3 text-sm">
          A comida perde ou ganha água no fogo. Pesar tudo depois de pronto acerta as calorias em 100 g.
        </p>
        {portion && <PortionTotals portion={portion} ingredients={draft.ingredients} />}
        <TextArea label="Modo de preparo (opcional)" value={draft.instructions} onChange={(e) => change({ instructions: e.target.value })} />
        <div className="grid gap-2">
          <Button type="submit">Salvar receita</Button>
          <Button variant="ghost" onClick={discard}>
            Descartar alterações
          </Button>
        </div>
      </form>
      {sheet && (
        <IngredientSheet key={sheet.ingredient?.id ?? 'new'} recipeId={draft.id} ingredient={sheet.ingredient} onSave={putIngredient} onRemove={removeIngredient} onClose={() => setSheet(null)} />
      )}
    </div>
  )
}

interface IngredientSheetProps {
  recipeId: string
  /** Without it, adds one after another until closed. */
  ingredient?: RecipeIngredient
  onSave: (ingredient: RecipeIngredient) => void
  onRemove: (ingredient: RecipeIngredient) => void
  onClose: () => void
}

function IngredientSheet({ recipeId, ingredient, onSave, onRemove, onClose }: IngredientSheetProps) {
  const initial: FoodText = ingredient
    ? { name: ingredient.name, grams: decimalText(ingredient.grams), per100: decimalText(ingredient.kcalPer100g), macros: ingredient.macrosPer100g }
    : EMPTY
  const [text, setText, clearText] = useDraft(ingredient ? ingredientDraftKey(ingredient.id) : newIngredientKey(recipeId), initial)
  const [error, setError] = useState<FoodError | null>(null)
  const [nameError, setNameError] = useState<string | null>(null)
  const [added, setAdded] = useState<string | null>(null)
  const nameField = useRef<HTMLInputElement>(null)
  const gramsField = useRef<HTMLInputElement>(null)
  const per100Field = useRef<HTMLInputElement>(null)
  const read = readWeight(text, MAX_RECIPE_GRAMS)
  /** First field still to fill, where Enter on the name goes. */
  const pending = 'error' in read ? (read.error.field === 'grams' ? gramsField : per100Field) : null

  function change(patch: Partial<FoodText>) {
    setText({ ...text, ...patch })
    setError(null)
    setNameError(null)
  }

  function save(event: FormEvent) {
    event.preventDefault()
    // The sheet is inside the page's form in React's tree.
    event.stopPropagation()
    const name = text.name.trim()
    if (!name) {
      setNameError('Digite o nome do ingrediente.')
      return nameField.current?.focus()
    }
    if ('error' in read) {
      setError(read.error)
      return pending?.current?.focus()
    }
    onSave({ id: ingredient?.id ?? newId(), name, ...read.weight })
    clearText(EMPTY)
    if (ingredient) return onClose()
    setAdded(name)
    nameField.current?.focus()
  }

  return (
    <Sheet title={ingredient ? 'Editar ingrediente' : 'Adicionar ingredientes'} onClose={onClose}>
      <form onSubmit={save} className="grid gap-4">
        {ingredient && (
          <UnsavedEdits
            value={text}
            saved={initial}
            onDiscard={() => {
              clearText(initial)
              setError(null)
              setNameError(null)
            }}
            onRestore={setText}
          />
        )}
        <div>
          <TextField
            ref={nameField}
            label="Nome"
            placeholder="Ex.: arroz cru"
            enterKeyHint={pending ? 'next' : 'done'}
            data-autofocus
            onKeyDown={(e) => goOnEnter(e, pending)}
            value={text.name}
            error={nameError}
            onChange={(e) => change({ name: e.target.value })}
          />
          <FoodSuggestions
            text={text}
            preferRaw
            onPick={(food) => {
              // The list goes away first, or the field would be scrolled to where it no longer is.
              flushSync(() => change(food))
              focusWeight(gramsField.current)
            }}
          />
        </div>
        <WeightFields text={text} error={error} gramsRef={gramsField} per100Ref={per100Field} onChange={change} />
        {'weight' in read && <p className="text-2xl font-extrabold tabular-nums">{formatNumber(kcalByWeight(read.weight))} kcal</p>}
        <Button type="submit">{ingredient ? 'Salvar' : 'Adicionar'}</Button>
        <p role="status" className="text-muted text-sm empty:hidden">
          {added && `${added} entrou na receita. Adicione outro ou feche.`}
        </p>
        {ingredient && (
          <Button
            variant="ghost"
            icon={TrashIcon}
            onClick={() => {
              clearText(EMPTY)
              onRemove(ingredient)
            }}
          >
            Tirar da receita
          </Button>
        )}
        <FoodSource />
      </form>
    </Sheet>
  )
}
