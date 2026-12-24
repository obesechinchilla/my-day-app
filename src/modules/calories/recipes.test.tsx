import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, it } from 'vitest'
import { db, type RecipeIngredient } from '@/shared/db'
import { addDays, today } from '@/shared/lib/dates'
import { matchRoute, usePath } from '@/shared/lib/router'
import { ToastHost } from '@/shared/ui'
import { addMeal, deleteMeal, kcalByWeight, listMeals, recentFoods } from './data'
import {
  blankRecipe, deleteRecipe, draftPortion, eatFromBatch, eatFromRecipe, finishBatch, getRecipe, openBatches, portionOf, prepareBatch, repeatMeal, saveRecipe, searchRecipes, toRecipeDraft,
} from './recipes'
import { Screen } from './Screen'
import { findFoods } from './findFoods'
import { addRecipesToShopping, addShoppingItem, addToShopping, clearChecked, deleteShoppingItem, formatGrams, listShopping, setChecked } from './shopping'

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
  expect(await deleteRecipe(saved.id)).toBeNull()
  await undo!()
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
  await undoMeal!()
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
  await eatFromBatch(batch!.id, DAY)
  const undo = await finishBatch(batch!.id)
  expect(await openBatches()).toEqual([])
  expect(await finishBatch(batch!.id)).toBeNull()
  // Portions were eaten, so it did happen: the XP stays.
  expect(await events('calories.prep')).toHaveLength(1)
  await undo!()
  expect(await openBatches()).toMatchObject([{ left: 2 }])
})

it('deletes a batch nobody ate from, with its XP, and undo brings both back', async () => {
  await prepareBatch(await recipe(), 8)
  const before = [await db.batches.toArray(), await events('calories.prep')]
  const undo = await finishBatch((await openBatches())[0]!.id)
  expect([await db.batches.count(), await events('calories.prep')]).toEqual([0, []])
  await undo!()
  expect([await db.batches.toArray(), await events('calories.prep')]).toEqual(before)
})

it('takes a repeated meal from the batch of the next week', async () => {
  const saved = await recipe()
  await prepareBatch(saved, 1)
  await eatFromBatch((await openBatches())[0]!.id, DAY)
  const [meal] = await listMeals(DAY)
  await prepareBatch(saved, 4)
  expect(await repeatMeal(meal!, DAY)).toMatchObject({ left: 3 })
  expect(await openBatches()).toMatchObject([{ left: 3 }])
})

it('takes a repeated meal from its batch only while it is open', async () => {
  await prepareBatch(await recipe(), 2)
  const [batch] = await openBatches()
  await eatFromBatch(batch!.id, DAY)
  const [meal] = await listMeals(DAY)
  expect(await repeatMeal(meal!, DAY)).toMatchObject({ left: 0 })
  expect(await repeatMeal(meal!, DAY)).toMatchObject({ left: null })
  expect((await listMeals(DAY)).filter((m) => m.batchId === batch!.id)).toHaveLength(2)
  expect(await listMeals(DAY)).toHaveLength(3)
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
  await undoClear!()
  expect((await listShopping()).filter((i) => i.checkedAt)).toHaveLength(1)
  await undo()
  // Written after the recipes were added, so it stays.
  expect(await amounts()).toEqual({ 'arroz branco cru': 100, Sal: null })
  const [item] = await listShopping()
  expect(await deleteShoppingItem(item!.id)).not.toBeNull()
  expect(await deleteShoppingItem(item!.id)).toBeNull()
  expect([formatGrams(800), formatGrams(1500)]).toEqual(['800 g', '1,5 kg'])
})

it('undoes one of two additions without losing the other', async () => {
  const undoFirst = await addToShopping([{ name: 'Frango', grams: 500 }])
  const undoSecond = await addToShopping([{ name: 'Frango', grams: 300 }])
  await undoFirst()
  expect(await listShopping()).toMatchObject([{ name: 'Frango', grams: 300 }])
  await undoSecond()
  expect(await listShopping()).toMatchObject([{ grams: null }])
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
  expect(screen.queryByRole('button', { name: /Comi uma porção de/ })).not.toBeInTheDocument()
  await user.click(await button('Comi uma porção agora'))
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

it('goes to the first field to fix', async () => {
  window.location.hash = '/calorias/receitas/nova'
  render(<Page />)
  await user.click(await button('Salvar receita'))
  await waitFor(() => expect(screen.getByLabelText('Nome')).toHaveFocus())
  await user.type(screen.getByLabelText('Nome'), 'Sopa')
  await user.click(await button('Salvar receita'))
  await waitFor(() => expect(screen.getByRole('button', { name: 'Adicionar ingrediente' })).toHaveFocus())
})

it('ignores a double tap on eating and shopping', async () => {
  const saved = await recipe()
  window.location.hash = `/calorias/receitas/${saved.id}`
  render(<Page />)
  await user.dblClick(await button('Comi uma porção agora'))
  await user.dblClick(await button('Pôr na lista de compras'))
  await screen.findByText('Ingredientes na lista de compras')
  expect(await listMeals(DAY)).toHaveLength(1)
  expect((await listShopping()).map((i) => i.grams).sort()).toEqual([200, 600])
})

it('says when portions were made and how many remain', async () => {
  await prepareBatch(await recipe(), 2, addDays(DAY, -1))
  render(<Page />)
  expect(await screen.findByText(/2 porções de .* kcal, feitas ontem$/)).toBeVisible()
  await user.click(await button('Comi uma porção de Frango com arroz'))
  expect(await screen.findByText('Registrado: Frango com arroz. Resta 1')).toBeVisible()
})

it('repeats a portion from the day screen, discounting it', async () => {
  await prepareBatch(await recipe({ name: 'Marmita fit' }), 3)
  await eatFromBatch((await openBatches())[0]!.id, DAY)
  window.location.hash = '/calorias'
  render(<Page />)
  await user.click(await button(/^Repetir Marmita fit/))
  expect(await screen.findByText('Registrado: Marmita fit. Resta 1')).toBeVisible()
})

it('takes an ingredient out with undo, keeping later edits', async () => {
  const saved = await recipe()
  window.location.hash = `/calorias/receitas/${saved.id}/editar`
  render(<Page />)
  await user.click(await button(/^Arroz branco cru/))
  await user.click(await button('Tirar da receita'))
  await user.type(screen.getByLabelText('Nome'), ' novo')
  await user.click(await button('Desfazer'))
  expect(await button(/^Arroz branco cru/)).toBeVisible()
  expect(screen.getByLabelText('Nome')).toHaveValue('Frango com arroz novo')
  const rows = screen.getAllByRole('button', { name: /Editar$/ })
  expect(rows[0]).toHaveTextContent('Arroz branco cru')
})

it('points out unsaved ingredient edits and drops them when the recipe is saved', async () => {
  const saved = await recipe()
  window.location.hash = `/calorias/receitas/${saved.id}/editar`
  render(<Page />)
  await user.click(await button(/^Arroz branco cru/))
  await user.type(screen.getByLabelText('Peso (g)'), '2000')
  await user.click(await button('Fechar'))
  await user.click(await button(/^Arroz branco cru/))
  expect(screen.getByText('Alterações não salvas')).toBeVisible()
  expect(screen.getByLabelText('Peso (g)')).toHaveValue('2000')
  await user.click(await button('Fechar'))
  await user.click(await button('Salvar receita'))
  await user.click(await screen.findByRole('link', { name: 'Editar receita' }))
  await user.click(await button(/^Arroz branco cru/))
  expect(screen.getByLabelText('Peso (g)')).toHaveValue('200')
  expect(screen.queryByText('Alterações não salvas')).not.toBeInTheDocument()
})

it('goes on to the weight on Enter, without an error', async () => {
  window.location.hash = '/calorias/receitas/nova'
  render(<Page />)
  await user.click(await button('Adicionar ingrediente'))
  await user.keyboard('Tempero{Enter}')
  expect(screen.getByLabelText('Peso (g)')).toHaveFocus()
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
})

it('says that an item is already on the shopping list', async () => {
  expect(await addShoppingItem('Arroz')).toBe(true)
  window.location.hash = '/calorias/compras'
  render(<Page />)
  await user.type(await screen.findByLabelText('Novo item'), 'arroz{Enter}')
  expect(await screen.findByText('arroz já está na lista')).toBeVisible()
  expect(await listShopping()).toHaveLength(1)
  await setChecked((await listShopping())[0]!.id, true)
  expect(await addShoppingItem('Arroz')).toBe(true)
})

it('adds the recipes of the week once on a double tap', async () => {
  await recipe({ ingredients: [rice] })
  window.location.hash = '/calorias/compras'
  render(<Page />)
  await user.click(await button('Adicionar das receitas'))
  await user.click(await button('Mais vezes de Frango com arroz'))
  await user.dblClick(await button('Pôr na lista de compras'))
  await screen.findByText('Ingredientes na lista de compras')
  expect(await listShopping()).toMatchObject([{ grams: 200 }])
})

it('repeats a meal without a batch as a plain one', async () => {
  await addMeal(DAY, { name: 'Pão', kcal: 200, time: '08:00' })
  expect(await repeatMeal((await listMeals(DAY))[0]!, DAY)).toMatchObject({ left: null })
})

it('says what was really eaten when the recipe changed after the portions were prepared', async () => {
  const old = await recipe()
  await prepareBatch(old, 4)
  const changed = await recipe({ id: old.id, name: 'Frango novo', servings: '5' })
  const eaten = await eatFromRecipe(changed, DAY)
  const [meal] = await listMeals(DAY)
  expect(eaten).toMatchObject({ name: 'Frango com arroz', kcal: meal!.kcal, left: 3 })
  expect(meal!.name).toBe('Frango com arroz')
})

it('offers again an ingredient only used in a recipe, after the foods eaten', async () => {
  await recipe()
  await addMeal(DAY, { name: 'Arroz branco cru', kcal: 0, time: '', weight: { grams: 100, kcalPer100g: 360, macrosPer100g: null } })
  expect(await recentFoods(10)).toMatchObject([{ name: 'Arroz branco cru', kcalPer100g: 360 }, { name: 'Peito de frango cru', kcalPer100g: 119 }])
})

it('suggests the cooked food for a meal even after its raw one went into a recipe', async () => {
  await recipe()
  const names = async (preferRaw: boolean) => findFoods('arroz', await recentFoods(50), 5, preferRaw).map((f) => f.name)
  expect((await names(false))[0]).toBe('Arroz branco cozido')
  expect((await names(true))[0]).toBe('Arroz branco cru')
})

it('keeps the macros of a dough with water and salt', () => {
  const food = (name: string, grams: number, kcalPer100g: number, carbs?: number): RecipeIngredient => ({
    id: name, name, grams, kcalPer100g, macrosPer100g: carbs === undefined ? null : { carbs, protein: 10, fat: 1 },
  })
  const dough = [food('Farinha', 500, 360, 75), food('Água', 400, 0), food('Sal', 10, 0)]
  expect(portionOf({ ingredients: dough, servings: 1, cookedGrams: 750 }).macrosPer100g).toEqual({ carbs: 50, protein: 6.7, fat: 0.7 })
  expect(portionOf({ ingredients: [...dough, food('Fermento', 5, 300)], servings: 1, cookedGrams: 750 }).macrosPer100g).toBeNull()
})

it('takes a prepared portion when repeating one eaten from the pot', async () => {
  const saved = await recipe()
  await eatFromRecipe(saved, DAY)
  await prepareBatch(saved, 5)
  expect(await repeatMeal((await listMeals(DAY))[0]!, DAY)).toMatchObject({ left: 4 })
})

it('writes weights to the gram', () => {
  expect([formatGrams(1125), formatGrams(1665), formatGrams(2000), formatGrams(10.5)]).toEqual(['1,125 kg', '1,665 kg', '2 kg', '10,5 g'])
})

it('keeps an ingredient that was typed but not added, and says so', async () => {
  const user = userEvent.setup()
  const page = render(<Screen path={['receitas', 'nova']} />)
  await user.click(await screen.findByRole('button', { name: 'Adicionar ingrediente' }))
  await user.type(screen.getByRole('dialog').querySelector('input')!, 'Centeio')
  await user.click(screen.getByRole('button', { name: 'Fechar' }))
  expect(await screen.findByText(/Falta adicionar Centeio/)).toBeInTheDocument()
  page.unmount()
  render(<Screen path={['receitas', 'nova']} />)
  expect(await screen.findByText(/Falta adicionar Centeio/)).toBeInTheDocument()
})
