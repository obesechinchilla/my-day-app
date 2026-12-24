import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it, vi } from 'vitest'
import { today } from '@/shared/lib/dates'
import { matchRoute, usePath } from '@/shared/lib/router'
import { ToastHost } from '@/shared/ui'
import { canStep, scaledPortion, scaleRecipe, stepTimes, timesFor } from './cooking'
import { blankRecipe, getRecipe, openBatches, portionOf, saveRecipe } from './recipes'
import { Screen } from './Screen'
import { listMeals } from './data'
import { listShopping } from './shopping'

const flour = { id: 'f', name: 'Farinha', grams: 500, kcalPer100g: 360, macrosPer100g: null }
const yeast = { id: 'y', name: 'Fermento seco', grams: 7, kcalPer100g: 300, macrosPer100g: null }

async function bread() {
  await saveRecipe({ ...blankRecipe(), id: 'pao', name: 'Pão', servings: '10', cookedGrams: '850', ingredients: [flour, yeast], instructions: 'Misturar 500 g de farinha.' })
  return (await getRecipe('pao'))!
}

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
async function open() {
  await bread()
  window.location.hash = '/calorias/receitas/pao'
  return render(<Page />)
}
const ingredient = (name: RegExp) => screen.findByRole('checkbox', { name })

it('goes in halves, also from an amount between them', () => {
  expect([stepTimes(1, 1), stepTimes(1, -1), stepTimes(1.4, 1), stepTimes(1.4, -1), stepTimes(0.3, 1), stepTimes(10, 1)]).toEqual([1.5, 0.5, 1.5, 1, 0.5, 10])
  expect([canStep(0.5, -1), canStep(0.3, -1), canStep(1, -1), canStep(10, 1)]).toEqual([false, false, true, false])
})

it('finds the amount for the weight there is, within reason', () => {
  expect(timesFor(flour, 700)).toBe(1.4)
  expect(timesFor(flour, 20)).toBeNull()
  expect(timesFor(flour, 20_000)).toBeNull()
})

it('scales what goes in and what comes out', async () => {
  const recipe = await bread()
  expect(scaleRecipe(recipe, 1)).toBe(recipe)
  expect(scaleRecipe(recipe, 1.5)).toMatchObject({ servings: 15, cookedGrams: 1275, ingredients: [{ grams: 750 }, { grams: 10.5 }] })
  expect(scaleRecipe(recipe, 1 / 3)).toMatchObject({ servings: 3, ingredients: [{ grams: 167 }, { grams: 2.3 }] })
  // Never more or fewer than can be prepared.
  expect([scaleRecipe(recipe, 10).servings, scaleRecipe({ ...recipe, servings: 1 }, 0.1).servings]).toEqual([50, 1])
})

it('doubles the ingredients, the shopping and the portions, but not the recipe', async () => {
  await open()
  const before = await getRecipe('pao')
  await user.click(await button('Fazer mais'))
  await user.click(await button('Fazer mais'))
  expect(await ingredient(/^Farinha/)).toHaveTextContent('Farinha 1 kg')
  expect(screen.getByRole('group', { name: 'Quantidade da receita' })).toHaveTextContent('2× a receita 20 porções, 1,7 kg depois de pronto')
  expect(screen.getByText('Os pesos escritos abaixo são os da receita original.')).toBeInTheDocument()
  await user.click(await button('Pôr na lista de compras'))
  await waitFor(async () => expect((await listShopping()).map((i) => i.grams)).toEqual([1000, 14]))

  await user.click(await button('Preparei marmitas'))
  expect(within(screen.getByRole('group', { name: 'porções' })).getByText('20')).toBeInTheDocument()
  await user.click(await button('Salvar'))
  await waitFor(async () => expect(await openBatches()).toMatchObject([{ servings: 20, portion: { grams: 85 } }]))
  // Done: the next time starts from the recipe.
  expect(await ingredient(/^Farinha/)).toHaveTextContent('Farinha 500 g')
  expect(await getRecipe('pao')).toEqual(before)
  await user.click(await button('Desfazer'))
  await waitFor(async () => expect(await openBatches()).toEqual([]))
  expect(await ingredient(/^Farinha/)).toHaveTextContent('Farinha 1 kg')
})

it('follows the weight of what there is', async () => {
  await open()
  await user.click(await button('Calcular pelo peso que tenho'))
  await user.click(await button('Usar esta quantidade'))
  expect(screen.getByText('Digite o peso em gramas. Ex.: 700')).toBeInTheDocument()
  // Starts at the main ingredient.
  await user.type(screen.getByLabelText('Quanto você tem (g)'), '350')
  expect(screen.getByText('0,7× a receita, 7 porções')).toBeInTheDocument()
  await user.selectOptions(screen.getByLabelText('Ingrediente'), 'y')
  await user.click(await button('Usar esta quantidade'))
  expect(screen.getByText('Muito longe da receita, que usa 7 g.')).toBeInTheDocument()
  await user.clear(screen.getByLabelText('Quanto você tem (g)'))
  await user.type(screen.getByLabelText('Quanto você tem (g)'), '10{Enter}')
  expect(await ingredient(/^Fermento/)).toHaveTextContent('Fermento seco 10 g')
  expect(await ingredient(/^Farinha/)).toHaveTextContent('Farinha 714 g')
  expect(screen.getByRole('group', { name: 'Quantidade da receita' })).toHaveTextContent('1,43× a receita 14 porções de 86,7 g')
})

it('keeps what is in the bowl when the app is closed, until another day in the kitchen', async () => {
  const page = await open()
  await user.click(await ingredient(/^Farinha/))
  expect(await ingredient(/^Farinha/)).toBeChecked()
  page.unmount()
  const again = render(<Page />)
  expect(await ingredient(/^Farinha/)).toBeChecked()
  await user.click(await button('Recomeçar'))
  expect(await ingredient(/^Farinha/)).not.toBeChecked()
  await user.click(await button('Desfazer'))
  expect(await ingredient(/^Farinha/)).toBeChecked()
  again.unmount()

  const later = Date.now() + 49 * 3_600_000
  vi.spyOn(Date, 'now').mockReturnValue(later)
  render(<Page />)
  expect(await ingredient(/^Farinha/)).not.toBeChecked()
  // What was left from then does not come back with the first touch.
  await user.click(await ingredient(/^Fermento/))
  expect(await ingredient(/^Farinha/)).not.toBeChecked()
})

it('never makes calories appear or vanish when whole portions do not add up', async () => {
  const recipe = { ...(await bread()), servings: 1, cookedGrams: 200, ingredients: [{ ...flour, grams: 200, kcalPer100g: 300 }] }
  const total = (r: typeof recipe, times: number) => scaleRecipe(r, times).servings * scaledPortion(r, times).grams
  expect([scaleRecipe(recipe, 0.5).servings, total(recipe, 0.5)]).toEqual([1, 100])
  expect([scaleRecipe(recipe, 1.5).servings, total(recipe, 1.5)]).toEqual([2, 300])
  // More than fits in the most portions there can be.
  expect(total({ ...recipe, servings: 20, cookedGrams: 600 }, 4)).toBe(2400)
  // A portion is never too heavy to be registered.
  const heavy = { ...recipe, cookedGrams: 1800 }
  expect(scaleRecipe(heavy, 1.4).servings).toBe(2)
  expect(scaledPortion(recipe, 3)).toEqual(portionOf(recipe))
})

it('prepares and eats the calories really cooked', async () => {
  await saveRecipe({ ...blankRecipe(), id: 'pao', name: 'Omelete', servings: '1', ingredients: [{ ...flour, name: 'Ovo', grams: 200, kcalPer100g: 300 }] })
  window.location.hash = '/calorias/receitas/pao'
  render(<Page />)
  await user.click(await button('Fazer menos'))
  expect(screen.getByRole('group', { name: 'Quantidade da receita' })).toHaveTextContent('0,5× a receita 1 porção de 100 g')
  await user.click(await button('Comi uma porção agora'))
  await waitFor(async () => expect((await listMeals(today())).map((m) => m.kcal)).toEqual([300]))
  await user.click(await button('Pôr na lista de compras'))
  expect(await screen.findByText('Ingredientes de 0,5× a receita na lista de compras')).toBeInTheDocument()
  await user.click(await button('Preparei marmitas'))
  expect(screen.getByText('300 kcal cada')).toBeInTheDocument()
  await user.click(await button('Salvar'))
  await waitFor(async () => expect(await openBatches()).toMatchObject([{ servings: 1, portion: { grams: 100 } }]))
})

it('forgets the mark of an ingredient that left the recipe, and keeps one made after "Recomeçar"', async () => {
  const page = await open()
  await user.click(await ingredient(/^Fermento/))
  await user.click(await button('Recomeçar'))
  await user.click(await ingredient(/^Farinha/))
  await user.click(await button('Desfazer'))
  expect(await ingredient(/^Farinha/)).toBeChecked()
  expect(await ingredient(/^Fermento/)).toBeChecked()
  await user.click(await ingredient(/^Farinha/))
  page.unmount()
  await saveRecipe({ ...blankRecipe(), id: 'pao', name: 'Pão', servings: '10', ingredients: [flour] })
  render(<Page />)
  expect(await ingredient(/^Farinha/)).not.toBeChecked()
  expect(screen.queryByRole('button', { name: 'Recomeçar' })).toBeNull()
})
