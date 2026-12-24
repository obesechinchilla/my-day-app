import { useState } from 'react'
import type { FoodWeight, Recipe, RecipeIngredient } from '@/shared/db'
import { useDraft } from '@/shared/lib/useDraft'
import { MAX_GRAMS } from './data'
import { MAX_SERVINGS, portionOf } from './recipes'

/** How the recipe is being made this time. The recipe itself never changes. */
export interface Cooking {
  /** How much of the recipe: 2 is double. */
  times: number
  /** Ids of the ingredients already in the bowl. */
  added: string[]
  /** Last change, as a timestamp. */
  at: number
}

export const MIN_TIMES = 0.1
export const MAX_TIMES = 10
const STEP = 0.5
/** Bread takes two days. After that, it is another time in the kitchen. */
const KEPT_MS = 48 * 3_600_000

const START: Cooking = { times: 1, added: [], at: 0 }

/** Kept on the device: people come and go while they cook. */
export function useCooking({ id: recipeId, ingredients }: Recipe) {
  const [stored, save] = useDraft<Cooking>(`calories.cooking.${recipeId}`, START)
  const [openedAt] = useState(() => Date.now())
  const isOld = (cooking: Cooking) => openedAt - cooking.at > KEPT_MS
  const current = isOld(stored) ? START : stored
  // The recipe may have been changed since.
  const cooking = { ...current, added: current.added.filter((id) => ingredients.some((i) => i.id === id)) }
  return {
    ...cooking,
    hasStarted: cooking.times !== 1 || cooking.added.length > 0,
    change: (patch: Partial<Cooking>) => save((now) => ({ ...(isOld(now) ? START : now), ...patch, at: Date.now() })),
    /** Returns the undo. */
    restart: () => {
      save(START)
      // What was marked after it stays.
      return () =>
        save((now) => ({
          times: now.times === 1 ? cooking.times : now.times,
          added: [...new Set([...cooking.added, ...now.added])],
          at: Date.now(),
        }))
    },
  }
}

/** Halves are the usual amounts; from another one, goes to the nearest half on that side. */
export function stepTimes(times: number, direction: 1 | -1): number {
  const steps = times / STEP
  const next = direction > 0 ? Math.floor(steps) + 1 : Math.ceil(steps) - 1
  return Math.min(MAX_TIMES, Math.max(STEP, next * STEP))
}

export const canStep = (times: number, direction: 1 | -1) => (direction > 0 ? times < MAX_TIMES : times > STEP)

/** To use up what there is of an ingredient. Null when it is too far from the recipe. */
export function timesFor(ingredient: RecipeIngredient, grams: number): number | null {
  const times = grams / ingredient.grams
  return times >= MIN_TIMES && times <= MAX_TIMES ? times : null
}

/** Kitchen scales have no use for "142,86 g", but a few grams of yeast need the decimal. */
const roundGrams = (grams: number) => (grams >= 20 ? Math.round(grams) : Math.round(grams * 10) / 10)

/** How many portions come out, always whole ones. */
function servingsFor(recipe: Recipe, times: number): number {
  const heaviest = Math.ceil((portionOf(recipe).grams * recipe.servings * times) / MAX_GRAMS)
  return Math.min(MAX_SERVINGS, Math.max(1, heaviest, Math.round(recipe.servings * times)))
}

/** When whole portions don't add up to the amount made, each is a little heavier or lighter, so no calories appear or vanish. */
export function scaledPortion(recipe: Recipe, times: number): FoodWeight {
  const portion = portionOf(recipe)
  const grams = (portion.grams * recipe.servings * times) / servingsFor(recipe, times)
  return times === 1 ? portion : { ...portion, grams: Math.min(MAX_GRAMS, Math.round(grams * 10) / 10) }
}

/** The same recipe in another amount: each portion keeps its weight, as far as whole ones allow, and there are more or fewer of them. */
export function scaleRecipe(recipe: Recipe, times: number): Recipe {
  if (times === 1) return recipe
  return {
    ...recipe,
    ingredients: recipe.ingredients.map((i) => ({ ...i, grams: roundGrams(i.grams * times) })),
    cookedGrams: recipe.cookedGrams === null ? null : roundGrams(recipe.cookedGrams * times),
    servings: servingsFor(recipe, times),
  }
}
