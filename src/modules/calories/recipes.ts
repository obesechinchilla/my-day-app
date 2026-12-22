import { db, type Batch, type FoodWeight, type Recipe, type RecipeIngredient } from '@/shared/db'
import { recordAction, removeRecordEvents, restoreEvents } from '@/shared/gamification'
import { nowIso, today, type Day } from '@/shared/lib/dates'
import { newId } from '@/shared/lib/id'
import { decimalText, formatNumber, normalize, parseDecimal } from '@/shared/lib/text'
import { CREATE_RECIPE, PREPARE_BATCH } from './actions'
import { addMeal, MAX_GRAMS, MAX_KCAL_PER_100G, parseGrams, sumFoods } from './data'

export const MAX_RECIPE_GRAMS = 20_000
export const MAX_SERVINGS = 50

/* ---------- Calculation ---------- */

export interface RecipeDraft {
  id: string
  name: string
  ingredients: RecipeIngredient[]
  servings: string
  cookedGrams: string
  instructions: string
}

export interface RecipeErrors {
  name?: string
  ingredients?: string
  servings?: string
  cookedGrams?: string
}

export const blankRecipe = (): RecipeDraft => ({ id: newId(), name: '', ingredients: [], servings: '4', cookedGrams: '', instructions: '' })

export const toRecipeDraft = (recipe: Recipe): RecipeDraft => ({
  id: recipe.id,
  name: recipe.name,
  ingredients: recipe.ingredients,
  servings: String(recipe.servings),
  cookedGrams: recipe.cookedGrams === null ? '' : decimalText(recipe.cookedGrams),
  instructions: recipe.instructions,
})

const round = (value: number) => Math.round(value * 10) / 10

/**
 * One portion. Cooking changes the weight, not the calories, so the total is spread over the
 * cooked weight when it is known, else over the weight of the ingredients.
 */
export function portionOf({ ingredients, servings, cookedGrams }: Pick<Recipe, 'ingredients' | 'servings' | 'cookedGrams'>): FoodWeight {
  const total = sumFoods(ingredients)
  const grams = cookedGrams ?? total.grams
  const per100 = (value: number) => round((value * 100) / grams)
  return {
    grams: round(grams / servings),
    kcalPer100g: per100(total.kcal),
    macrosPer100g: total.macros && { carbs: per100(total.macros.carbs), protein: per100(total.macros.protein), fat: per100(total.macros.fat) },
  }
}

export function parseServings(text: string): number | null {
  const value = parseDecimal(text)
  return value !== null && Number.isInteger(value) && value >= 1 && value <= MAX_SERVINGS ? value : null
}

/** What the draft gives so far; null while something needed for the sum is missing or invalid. */
export function draftPortion(draft: RecipeDraft): FoodWeight | null {
  const servings = parseServings(draft.servings)
  const cookedGrams = draft.cookedGrams.trim() ? parseGrams(draft.cookedGrams, MAX_RECIPE_GRAMS) : null
  if (!servings || !draft.ingredients.length || (draft.cookedGrams.trim() && cookedGrams === null)) return null
  return portionOf({ ingredients: draft.ingredients, servings, cookedGrams })
}

function validate(draft: RecipeDraft): RecipeErrors | null {
  const errors: RecipeErrors = {}
  if (!draft.name.trim()) errors.name = 'Dê um nome à receita.'
  if (!draft.ingredients.length) errors.ingredients = 'Adicione pelo menos um ingrediente.'
  if (!parseServings(draft.servings)) errors.servings = `De 1 a ${MAX_SERVINGS}.`
  if (draft.cookedGrams.trim() && parseGrams(draft.cookedGrams, MAX_RECIPE_GRAMS) === null) {
    errors.cookedGrams = `Até ${formatNumber(MAX_RECIPE_GRAMS)} g.`
  }
  const portion = draftPortion(draft)
  if (portion) {
    const m = portion.macrosPer100g
    if (portion.kcalPer100g > MAX_KCAL_PER_100G || (m && Math.max(m.carbs, m.protein, m.fat) > 100)) {
      errors.cookedGrams = 'Peso baixo demais para estes ingredientes.'
    } else if (portion.grams > MAX_GRAMS) errors.servings = `Divida em mais porções, de até ${formatNumber(MAX_GRAMS)} g.`
    else if (portion.grams <= 0) errors.servings = 'As porções ficaram pequenas demais.'
  }
  return Object.keys(errors).length ? errors : null
}

/* ---------- Recipes ---------- */

export const listRecipes = async (): Promise<Recipe[]> =>
  (await db.recipes.toArray()).sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'))

export const getRecipe = async (id: string): Promise<Recipe | null> => (await db.recipes.get(id)) ?? null

export const searchRecipes = (recipes: Recipe[], text: string): Recipe[] => {
  const words = normalize(text).split(/\s+/).filter(Boolean)
  return recipes.filter((r) => {
    const content = normalize([r.name, ...r.ingredients.map((i) => i.name)].join(' '))
    return words.every((word) => content.includes(word))
  })
}

/** Creates or updates. Returns what to fix, or null when saved. */
export async function saveRecipe(draft: RecipeDraft): Promise<RecipeErrors | null> {
  const errors = validate(draft)
  if (errors) return errors
  await db.transaction('rw', db.recipes, db.xpEvents, async () => {
    const now = nowIso()
    const existing = await db.recipes.get(draft.id)
    await db.recipes.put({
      id: draft.id,
      name: draft.name.trim(),
      ingredients: draft.ingredients,
      servings: parseServings(draft.servings)!,
      cookedGrams: draft.cookedGrams.trim() ? parseGrams(draft.cookedGrams, MAX_RECIPE_GRAMS) : null,
      instructions: draft.instructions.trim(),
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    })
    if (!existing) await recordAction(CREATE_RECIPE, draft.id)
  })
  return null
}

/** Meals and prepared portions stay. Returns the undo. */
export async function deleteRecipe(id: string): Promise<() => Promise<void>> {
  return db.transaction('rw', db.recipes, db.xpEvents, async () => {
    const recipe = await db.recipes.get(id)
    await db.recipes.delete(id)
    const events = await removeRecordEvents(id)
    return () =>
      db.transaction('rw', db.recipes, db.xpEvents, async () => {
        if (recipe) await db.recipes.put(recipe)
        await restoreEvents(events)
      })
  })
}

/* ---------- Prepared portions ---------- */

export interface OpenBatch extends Batch {
  left: number
}

async function withLeft(batch: Batch): Promise<OpenBatch> {
  return { ...batch, left: batch.servings - (await db.meals.where('batchId').equals(batch.id).count()) }
}

/** Batches with portions left, oldest first: the first to eat. */
export async function openBatches(): Promise<OpenBatch[]> {
  const batches = await Promise.all((await db.batches.filter((b) => b.finishedAt === null).toArray()).map(withLeft))
  return batches.filter((b) => b.left > 0).sort((a, b) => a.day.localeCompare(b.day) || a.createdAt.localeCompare(b.createdAt))
}

/** Returns the undo. */
export async function prepareBatch(recipe: Recipe, servings: number, day: Day = today()): Promise<() => Promise<void>> {
  if (!Number.isInteger(servings) || servings < 1 || servings > MAX_SERVINGS) throw new RangeError(`Invalid servings: ${servings}`)
  const batch: Batch = {
    id: newId(),
    recipeId: recipe.id,
    name: recipe.name,
    day,
    servings,
    portion: portionOf(recipe),
    finishedAt: null,
    createdAt: nowIso(),
  }
  await db.transaction('rw', db.batches, db.xpEvents, async () => {
    await db.batches.add(batch)
    await recordAction(PREPARE_BATCH, batch.id)
  })
  return () =>
    db.transaction('rw', db.batches, db.xpEvents, async () => {
      await db.batches.delete(batch.id)
      await removeRecordEvents(batch.id)
    })
}

/** Takes it off the list with portions left, e.g. given away. Returns the undo. */
export async function finishBatch(id: string): Promise<() => Promise<void>> {
  await db.batches.update(id, { finishedAt: nowIso() })
  return async () => {
    await db.batches.update(id, { finishedAt: null })
  }
}

/** Registers one portion as a meal. Null when the batch has none left, e.g. after a double tap. */
export function eatFromBatch(batchId: string, day: Day): Promise<{ mealId: string; left: number } | null> {
  return db.transaction('rw', db.batches, db.meals, db.xpEvents, async () => {
    const found = await db.batches.get(batchId)
    const batch = found && (await withLeft(found))
    if (!batch || batch.left <= 0) return null
    const mealId = await addMeal(day, { name: batch.name, kcal: 0, weight: batch.portion, time: '', batchId })
    return { mealId, left: batch.left - 1 }
  })
}

export const eatFromRecipe = (recipe: Recipe, day: Day): Promise<string> =>
  addMeal(day, { name: recipe.name, kcal: 0, weight: portionOf(recipe), time: '' })
