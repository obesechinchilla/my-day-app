import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, it } from 'vitest'
import { db, type RecipeIngredient } from '@/shared/db'
import { today } from '@/shared/lib/dates'
import { matchRoute, usePath } from '@/shared/lib/router'
import { ToastHost } from '@/shared/ui'
import { deleteMeal, kcalByWeight, listMeals } from './data'
import {
  blankRecipe, deleteRecipe, draftPortion, eatFromBatch, finishBatch, getRecipe, openBatches, portionOf, prepareBatch, saveRecipe, searchRecipes, toRecipeDraft,
} from './recipes'
import { Screen } from './Screen'
import { addRecipesToShopping, addToShopping, clearChecked, formatGrams, listShopping, setChecked } from './shopping'

const rice: RecipeIngredient = { id: 'i1', name: 'Arroz branco cru', grams: 200, kcalPer100g: 358, macrosPer100g: { carbs: 78.8, protein: 7.2, fat: 0.3 } }
const chicken: RecipeIngredient = { id: 'i2', name: 'Peito de frango cru', grams: 600, kcalPer100g: 119, macrosPer100g: { carbs: 0, protein: 21.5, fat: 3 } }
const DAY = today()

async function recipe(patch: Partial<ReturnType<typeof blankRecipe>> = {}) {
  const draft = { ...blankRecipe(), name: 'Frango com arroz', ingredients: [rice, chicken], ...patch }
  expect(await saveRecipe(draft)).toBeNull()
  return (await getRecipe(draft.id))!
}
const events = async (action: string) => (await db.xpEvents.toArray()).filter((e) => e.action === action)

it('divides the calories by portion and by the cooked weight', () => {
  // 716 + 714 = 1430 kcal
  const raw = portionOf({ ingredients: [rice, chicken], servings: 4, cookedGrams: null })
  expect(raw).toEqual({ grams: 200, kcalPer100g: 178.8, macrosPer100g: { carbs: 19.7, protein: 17.9, fat: 2.3 } })
  const cooked = portionOf({ ingredients: [rice, chicken], servings: 4, cookedGrams: 1000 })
  expect(cooked).toMatchObject({ grams: 250, kcalPer100g: 143 })
  // Water changes the weight, never the calories of the portion.
  expect(Math.abs(kcalByWeight(raw) - 357.5)).toBeLessThanOrEqual(1)
  expect(Math.abs(kcalByWeight(cooked) - 357.5)).toBeLessThanOrEqual(1)
})

it('has no macros when an ingredient has none', () => {
  expect(portionOf({ ingredients: [rice, { ...chicken, macrosPer100g: null }], servings: 1, cookedGrams: null }).macrosPer100g).toBeNull()
})

it('says what to fix and keeps impossible weights out', async () => {
  expect(await saveRecipe({ ...blankRecipe(), servings: '0' })).toEqual({
    name: expect.any(String), ingredients: expect.any(String), servings: expect.any(String),
  })
  const base = { ...blankRecipe(), name: 'X', ingredients: [rice, chicken] }
  expect(await saveRecipe({ ...base, cookedGrams: '50' })).toEqual({ cookedGrams: expect.any(String) })
  expect(await saveRecipe({ ...base, cookedGrams: 'abc' })).toEqual({ cookedGrams: expect.any(String) })
  expect(await saveRecipe({ ...base, cookedGrams: '9000', servings: '1' })).toEqual({ servings: expect.any(String) })
  expect(draftPortion({ ...base, servings: '' })).toBeNull()
  expect(await db.recipes.count()).toBe(0)
})

it('gives XP once for a recipe, keeps the draft format and restores a deleted one', async () => {
  const saved = await recipe({ cookedGrams: '1000,5' })
  expect(toRecipeDraft(saved)).toMatchObject({ servings: '4', cookedGrams: '1000,5' })
  await saveRecipe({ ...toRecipeDraft(saved), name: 'Outro nome' })
  expect(await events('calories.recipe')).toHaveLength(1)
  const undo = await deleteRecipe(saved.id)
  expect(await getRecipe(saved.id)).toBeNull()
  expect(await events('calories.recipe')).toHaveLength(0)
  await undo()
  expect(await getRecipe(saved.id)).toMatchObject({ name: 'Outro nome' })
  expect(await events('calories.recipe')).toHaveLength(1)
})

it('counts the portions left from the meals', async () => {
  const saved = await recipe()
  const undoBatch = await prepareBatch(saved, 2)
  const [batch] = await openBatches()
  expect(batch).toMatchObject({ name: 'Frango com arroz', left: 2, day: DAY })

  const first = await eatFromBatch(batch!.id, DAY)
  expect(first).toMatchObject({ left: 1 })
  // Two taps at once never eat more than there is.
  const both = await Promise.all([eatFromBatch(batch!.id, DAY), eatFromBatch(batch!.id, DAY)])
  expect(both.filter(Boolean)).toHaveLength(1)
  expect(await openBatches()).toEqual([])
  expect(await listMeals(DAY)).toHaveLength(2)
  expect(await events('calories.log')).toHaveLength(2)

  // Deleting the meal gives the portion back; undoing takes it again.
  const undoMeal = await deleteMeal(first!.mealId)
  expect(await openBatches()).toMatchObject([{ left: 1 }])
  await undoMeal()
  expect(await openBatches()).toEqual([])

  await undoBatch()
  expect(await db.batches.count()).toBe(0)
  expect(await events('calories.prep')).toHaveLength(0)
  expect(await listMeals(DAY)).toHaveLength(2)
})

it('keeps a batch as it was made and lets it leave the list', async () => {
  const saved = await recipe()
  await prepareBatch(saved, 3)
  await saveRecipe({ ...toRecipeDraft(saved), name: 'Nova versão', servings: '8' })
  const [batch] = await openBatches()
  expect(batch).toMatchObject({ name: 'Frango com arroz', portion: { grams: 200 } })
  const undo = await finishBatch(batch!.id)
  expect(await openBatches()).toEqual([])
  await undo()
  expect(await openBatches()).toHaveLength(1)
})

it('finds recipes by name or ingredient', async () => {
  const saved = await recipe()
  expect(searchRecipes([saved], 'arróz frango')).toHaveLength(1)
  expect(searchRecipes([saved], 'peito')).toHaveLength(1)
  expect(searchRecipes([saved], 'atum')).toHaveLength(0)
})

it('sums the shopping list, without touching what was already bought', async () => {
  const saved = await recipe()
  await addToShopping([{ name: 'arroz branco cru', grams: 100 }, { name: 'Sal', grams: null }])
  await setChecked((await listShopping()).find((i) => i.name === 'Sal')!.id, true)
  const undo = await addRecipesToShopping([{ recipe: saved, times: 2 }])
  await addToShopping([{ name: 'Sal', grams: null }])
  const amounts = async () => Object.fromEntries((await listShopping()).filter((i) => !i.checkedAt).map((i) => [i.name, i.grams]))
  expect(await amounts()).toEqual({ 'arroz branco cru': 500, 'Peito de frango cru': 1200, Sal: null })
  const undoClear = await clearChecked()
  expect((await listShopping()).filter((i) => i.checkedAt)).toHaveLength(0)
  await undoClear()
  expect((await listShopping()).filter((i) => i.checkedAt)).toHaveLength(1)
  await undo()
  // Written after the recipes were added, so it stays.
  expect(await amounts()).toEqual({ 'arroz branco cru': 100, Sal: null })
  expect([formatGrams(800), formatGrams(1500)]).toEqual(['800 g', '1,5 kg'])
})

/* ---------- Screens ---------- */

function Page() {
  return (
    <>
      <Screen path={matchRoute(usePath(), '/calorias') ?? []} />
      <ToastHost />
    </>
  )
}
const user = userEvent.setup()
const button = (name: string | RegExp) => screen.findByRole('button', { name })

beforeEach(() => {
  window.location.hash = '/calorias/receitas'
})

it('goes from a new recipe to an eaten portion and the shopping list', async () => {
  render(<Page />)
  await user.click(await button('Nova receita'))
  await user.type(await screen.findByLabelText('Nome'), 'Arroz da semana')
  await user.click(await button('Adicionar ingrediente'))
  const dialog = await screen.findByRole('dialog')
  await user.type(within(dialog).getByLabelText('Nome'), 'arroz')
  // For cooking, the raw food comes first.
  const [first] = await within(dialog).findAllByRole('button', { name: /kcal$/ })
  expect(first).toHaveTextContent('Arroz branco cru')
  await user.click(first!)
  await user.keyboard('400{Enter}')
  expect(await within(dialog).findByText(/entrou na receita/)).toBeInTheDocument()
  expect(within(dialog).getByLabelText('Nome')).toHaveFocus()
  await user.click(within(dialog).getByRole('button', { name: 'Fechar' }))
  expect(await screen.findByRole('region', { name: 'Calorias da receita' })).toHaveTextContent('358 kcal por porção de 100 g')
  await user.click(await button('Salvar receita'))

  await user.click(await button('Preparei marmitas'))
  await user.click(await button('Salvar'))
  await user.click(await button('Comi uma porção de Arroz da semana'))
  expect(await screen.findByText(/Restam 3/)).toBeInTheDocument()
  expect(await screen.findByText(/3 porções de 358 kcal, feitas hoje/)).toBeInTheDocument()
  expect(await listMeals(DAY)).toMatchObject([{ name: 'Arroz da semana', kcal: 358 }])

  await user.click(await button('Pôr na lista de compras'))
  window.location.hash = '/calorias/compras'
  const list = await screen.findByRole('list', { name: 'Lista de compras' })
  expect(list).toHaveTextContent('Arroz branco cru400 g')
  await user.click(within(list).getByRole('checkbox'))
  await user.click(await button('Tirar os comprados'))
  expect(await screen.findByText('Nada para comprar')).toBeInTheDocument()
})

it('keeps the recipe being written when the page is left', async () => {
  window.location.hash = '/calorias/receitas/nova'
  const page = render(<Page />)
  await user.type(await screen.findByLabelText('Nome'), 'Sopa')
  await user.click(await button('Salvar receita'))
  expect(screen.getByRole('alert')).toHaveTextContent('Adicione pelo menos um ingrediente')
  page.unmount()
  render(<Page />)
  await waitFor(() => expect(screen.getByLabelText('Nome')).toHaveValue('Sopa'))
})
