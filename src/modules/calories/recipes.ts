import { db, type Batch, type FoodWeight, type Meal, type Recipe, type RecipeIngredient } from '@/shared/db'
import { recordAction, removeRecordEvents, restoreEvents } from '@/shared/gamification'
import { nowIso, today, type Day } from '@/shared/lib/dates'
import { newId } from '@/shared/lib/id'
import { decimalText, formatNumber, normalize, parseDecimal } from '@/shared/lib/text'
import { CREATE_RECIPE, PREPARE_BATCH } from './actions'
import { addMeal, kcalByWeight, MAX_GRAMS, MAX_KCAL_PER_100G, parseGrams, sumFoods } from './data'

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
    errors.cookedGrams = `Digite um peso de até ${formatNumber(MAX_RECIPE_GRAMS)} g ou deixe vazio.`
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

/** Meals and prepared portions stay. Returns the undo, or null when it was already deleted. */
export async function deleteRecipe(id: string): Promise<(() => Promise<void>) | null> {
  return db.transaction('rw', db.recipes, db.xpEvents, async () => {
    const recipe = await db.recipes.get(id)
    if (!recipe) return null
    await db.recipes.delete(id)
    const events = await removeRecordEvents(id)
    return () =>
      db.transaction('rw', db.recipes, db.xpEvents, async () => {
        await db.recipes.put(recipe)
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
export async function prepareBatch(recipe: Recipe, servings: number, day: Day = today(), portion = portionOf(recipe)): Promise<() => Promise<void>> {
  if (!Number.isInteger(servings) || servings < 1 || servings > MAX_SERVINGS) throw new RangeError(`Invalid servings: ${servings}`)
  const batch: Batch = {
    id: newId(),
    recipeId: recipe.id,
    name: recipe.name,
    day,
    servings,
    portion,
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

/**
 * Takes it off the list with portions left, e.g. given away. One nobody ate from, e.g. prepared by mistake,
 * is deleted with its XP. Returns the undo, or null when it was already off the list.
 */
export async function finishBatch(id: string): Promise<(() => Promise<void>) | null> {
  return db.transaction('rw', db.batches, db.meals, db.xpEvents, async () => {
    const batch = await db.batches.get(id)
    if (!batch || batch.finishedAt !== null) return null
    const wasEaten = (await withLeft(batch)).left < batch.servings
    if (wasEaten) await db.batches.update(id, { finishedAt: nowIso() })
    else await db.batches.delete(id)
    const events = wasEaten ? [] : await removeRecordEvents(id)
    return () =>
      db.transaction('rw', db.batches, db.xpEvents, async () => {
        await db.batches.put(batch)
        await restoreEvents(events)
      })
  })
}

/** A meal just registered; `left` is what remains of its batch, null when it came from none. */
export interface Eaten {
  mealId: string
  /** As saved: a batch keeps the name and the calories from when it was prepared. */
  name: string
  kcal: number
  left: number | null
}

/** The batch, while it is on the list. */
async function openBatch(id: string): Promise<OpenBatch | null> {
  const found = await db.batches.get(id)
  if (!found || found.finishedAt !== null) return null
  const batch = await withLeft(found)
  return batch.left > 0 ? batch : null
}

/** Registers one portion as a meal. Null when the batch has none left, e.g. after a double tap. */
export function eatFromBatch(batchId: string, day: Day, time = ''): Promise<Eaten | null> {
  return db.transaction('rw', db.batches, db.meals, db.xpEvents, async () => {
    const batch = await openBatch(batchId)
    if (!batch) return null
    const mealId = await addMeal(day, { name: batch.name, kcal: 0, weight: batch.portion, time, batchId })
    return { mealId, name: batch.name, kcal: kcalByWeight(batch.portion), left: batch.left - 1 }
  })
}

/** Eats from the oldest batch of the recipe; without one, registers a portion just cooked. */
export function eatFromRecipe(recipe: Recipe, day: Day, weight = portionOf(recipe)): Promise<Eaten> {
  return db.transaction('rw', db.batches, db.meals, db.xpEvents, async () => {
    const batch = (await openBatches()).find((b) => b.recipeId === recipe.id)
    const eaten = batch && (await eatFromBatch(batch.id, day))
    if (eaten) return eaten
    return { mealId: await addMeal(day, { name: recipe.name, kcal: 0, weight, time: '' }), name: recipe.name, kcal: kcalByWeight(weight), left: null }
  })
}

/**
 * Registers the same meal again on `day`, at the current time without a `time`. One that was prepared takes a portion of the
 * same recipe while there are any, from its batch or a newer one. So does one eaten from the pot, known by its name.
 */
export function repeatMeal(meal: Meal, day: Day, time = ''): Promise<Eaten> {
  return db.transaction('rw', db.batches, db.meals, db.xpEvents, async () => {
    const batch = meal.batchId ? await openBatch(meal.batchId) : null
    if (!batch && meal.weight) {
      const recipeId = meal.batchId ? (await db.batches.get(meal.batchId))?.recipeId : null
      const newer = (await openBatches()).find((b) => (recipeId ? b.recipeId === recipeId : normalize(b.name) === normalize(meal.name)))
      const eaten = newer && (await eatFromBatch(newer.id, day, time))
      if (eaten) return eaten
    }
    const mealId = await addMeal(day, { name: meal.name, kcal: meal.kcal, weight: meal.weight, time, batchId: batch?.id })
    return { mealId, name: meal.name, kcal: meal.kcal, left: batch && batch.left - 1 }
  })
}
