import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, it, vi } from 'vitest'
import { listEvents } from '@/shared/gamification'
import { addDays, today } from '@/shared/lib/dates'
import { matchRoute, usePath } from '@/shared/lib/router'
import { ToastHost } from '@/shared/ui'
import { addMeal, listMeals, setGoal } from './data'
import { Screen } from './Screen'
import { TodaySummary } from './TodaySummary'

function Page() {
  return (
    <>
      <Screen path={matchRoute(usePath(), '/calorias') ?? []} />
      <ToastHost />
    </>
  )
}

const user = userEvent.setup()
const total = () => screen.findByRole('region', { name: 'Total do dia' })
const button = (name: string | RegExp) => screen.findByRole('button', { name })

beforeEach(() => {
  window.location.hash = '/calorias'
})

it('registers, totals, repeats, undoes, and stays neutral above the goal', async () => {
  await setGoal(1000)
  render(<Page />)
  await user.click(await button('Registrar refeição'))
  // Enter on the name goes on to the calories, without an error.
  await user.keyboard('Almoço{Enter}')
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  expect(screen.getByLabelText('Calorias (kcal)')).toHaveFocus()
  await user.keyboard('{Enter}')
  expect(screen.getByRole('alert')).toHaveTextContent('Digite as calorias')
  await user.keyboard('600{Enter}')
  await waitFor(async () => expect(await total()).toHaveTextContent('600 de 1.000 kcal'))
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

  await user.click(await button('Repetir Almoço 600 kcal'))
  await waitFor(async () => expect(await total()).toHaveTextContent(/^1\.200 de 1\.000 kcal$/))
  expect(document.body.innerHTML).not.toMatch(/danger|exced|ultrapass|acima|parabéns/i)

  await user.click(await button('Desfazer'))
  await waitFor(async () => expect(await total()).toHaveTextContent('600 de 1.000 kcal'))
})

it('suggests recent meals while typing', async () => {
  await addMeal(today(), { name: 'Pão com ovo', kcal: 320, time: '08:00' })
  render(<Page />)
  await user.click(await button('Registrar refeição'))
  await user.keyboard('pao')
  const list = await screen.findByRole('list', { name: 'Refeições recentes parecidas' })
  await user.click(within(list).getByRole('button'))
  expect(screen.getByLabelText('Nome (opcional)')).toHaveValue('Pão com ovo')
  await user.keyboard('{Enter}')
  await waitFor(async () => expect(await total()).toHaveTextContent('640'))
})

it('edits and deletes a meal with undo', async () => {
  await addMeal(today(), { name: 'Lanche', kcal: 100, time: '16:00' })
  render(<Page />)
  await user.click(await button(/Editar$/))
  const kcal = screen.getByLabelText('Calorias (kcal)')
  await user.clear(kcal)
  await user.type(kcal, '150{Enter}')
  await waitFor(async () => expect(await total()).toHaveTextContent('150'))
  await user.click(await button(/Editar$/))
  await user.click(await button('Excluir refeição'))
  expect(await screen.findByText('Nada registrado neste dia')).toBeVisible()
  await user.click(await button('Desfazer'))
  expect(await button('16:00 Lanche 150 kcal Editar')).toBeVisible()
})

it('registers on the viewed day, blocks the future and returns to today', async () => {
  const yesterday = addDays(today(), -1)
  render(<Page />)
  expect(await button('Próximo dia')).toBeDisabled()
  await user.click(await button('Dia anterior'))
  expect(await screen.findByText('Ontem')).toBeVisible()
  await user.click(await button('Registrar refeição'))
  await user.type(screen.getByLabelText('Calorias (kcal)'), '90{Enter}')
  await waitFor(async () => expect(await listMeals(yesterday)).toMatchObject([{ name: 'Refeição', kcal: 90 }]))
  expect(await screen.findByText('Registrado ontem: Refeição')).toBeVisible()
  await user.click(await button(/^Repetir Refeição/))
  await waitFor(() => expect(screen.getAllByText('Registrado ontem: Refeição')).toHaveLength(2))
  await user.click(await button('Registrar refeição'))
  expect(screen.getByText('Dia: Ontem')).toBeVisible()
  await user.click(await button('Fechar'))
  await user.click(await button('Voltar para hoje'))
  expect(await screen.findByText('Hoje')).toBeVisible()
})

it.each(['9999-01-01', '2026-02-31', 'x'])('shows today for the address /calorias/%s', async (path) => {
  render(<Screen path={[path]} />)
  expect(await screen.findByText('Hoje')).toBeVisible()
})

it('sets, validates and removes the goal', async () => {
  render(<Page />)
  await user.click(await button('Definir meta'))
  await user.keyboard('0{Enter}')
  expect(screen.getByRole('alert')).toBeVisible()
  await user.clear(screen.getByLabelText('Meta (kcal)'))
  await user.keyboard('2.000{Enter}')
  await waitFor(async () => expect(await total()).toHaveTextContent('0 de 2.000 kcal'))
  await user.click(await button('Editar meta'))
  await user.click(await button('Remover meta'))
  expect(await button('Definir meta')).toBeVisible()
})

it('summarises today', async () => {
  render(<TodaySummary />)
  expect(await screen.findByText('Nada registrado hoje')).toBeVisible()
  await addMeal(today(), { name: 'Almoço', kcal: 1200, time: '12:00' })
  await setGoal(1000)
  expect(await screen.findByText('1.200')).toBeVisible()
  expect(await screen.findByText('de 1.000 kcal')).toBeVisible()
})

it('registers a meal from the summary', async () => {
  render(<TodaySummary />)
  await user.click(await button('Registrar refeição'))
  await user.type(screen.getByLabelText('Calorias (kcal)'), '350{Enter}')
  expect(await screen.findByText('350')).toBeVisible()
  expect(screen.queryByRole('dialog')).toBeNull()
})

it('calculates a meal by weight and remembers the food', async () => {
  render(<Page />)
  await user.click(await button('Registrar refeição'))
  await user.click(screen.getByLabelText('Por peso'))
  await user.type(screen.getByLabelText('Nome (opcional)'), 'Arroz{Enter}')
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  expect(screen.getByLabelText('Peso (g)')).toHaveFocus()
  await user.keyboard('150')
  await user.type(screen.getByLabelText('kcal em 100 g'), '128,5')
  expect(screen.getByLabelText('Calorias calculadas')).toHaveTextContent('193 kcal')
  await user.keyboard('{Enter}')
  expect(await button(/Arroz 150 g 193 kcal Editar$/)).toBeVisible()

  await user.click(await button('Registrar refeição'))
  await user.click(screen.getByLabelText('Por peso'))
  await user.type(screen.getByLabelText('Nome (opcional)'), 'arr')
  await user.click(within(await screen.findByRole('list', { name: 'Alimentos parecidos' })).getByRole('button', { name: /^Arroz\s*128,5/ }))
  expect(screen.getByLabelText('kcal em 100 g')).toHaveValue('128,5')
  await user.keyboard('200{Enter}')
  await waitFor(async () => expect(await total()).toHaveTextContent('450'))

  await user.click(await button(/200 g 257 kcal Editar$/))
  expect(screen.getByLabelText('Por peso')).toBeChecked()
  expect(screen.getByLabelText('Peso (g)')).toHaveValue('200')
})

it('opens a draft saved by the previous version', async () => {
  localStorage.setItem('draft:calories.new', JSON.stringify({ name: 'Sopa', kcal: '180', time: '' }))
  render(<Page />)
  await user.click(await button('Registrar refeição'))
  expect(screen.getByLabelText('Total')).toBeChecked()
  await user.type(screen.getByLabelText('Calorias (kcal)'), '{Enter}')
  await waitFor(async () => expect(await listMeals(today())).toMatchObject([{ name: 'Sopa', kcal: 180, weight: null }]))
})

it('fills calories and macros from the food list', async () => {
  await addMeal(today(), { name: 'Pizza', kcal: 500, time: '10:00' })
  render(<Page />)
  await user.click(await button('Registrar refeição'))
  await user.click(screen.getByLabelText('Por peso'))
  await user.type(screen.getByLabelText('Nome (opcional)'), 'arroz bran')
  await user.click(await button(/^Arroz branco cozido/))
  expect(screen.getByLabelText('Peso (g)')).toHaveFocus()
  expect(screen.queryByRole('list', { name: 'Alimentos parecidos' })).not.toBeInTheDocument()
  await user.keyboard('150')
  expect(screen.getByLabelText('Macros calculados')).toHaveTextContent('Carboidratos42,2 gProteínas3,8 gGorduras0,3 g')
  await user.keyboard('{Enter}')
  expect(await screen.findByLabelText('Macros do dia')).toHaveTextContent('42,2 g')
  expect(await total()).toHaveTextContent('1 fica de fora')

  await user.click(await button('Registrar refeição'))
  expect(screen.getByLabelText('Por peso')).toBeChecked()
  await user.click(screen.getByRole('button', { name: 'Fechar' }))

  await user.click(await button(/^\d\d:\d\d Arroz branco cozido 150 g/))
  await user.type(screen.getByLabelText('kcal em 100 g'), '0')
  expect(screen.queryByLabelText('Macros calculados')).not.toBeInTheDocument()
})

it('points out edits left unsaved, and discards them with undo', async () => {
  await addMeal(today(), { name: 'Lanche', kcal: 100, time: '16:00' })
  render(<Page />)
  await user.click(await button(/Editar$/))
  await user.type(screen.getByLabelText('Calorias (kcal)'), '1000')
  // Only for what was left from before.
  expect(screen.queryByText('Alterações não salvas')).not.toBeInTheDocument()
  await user.click(await button('Fechar'))
  await user.click(await button(/Editar$/))
  expect(screen.getByText('Alterações não salvas')).toBeVisible()
  await user.click(await button('Descartar alterações'))
  expect(screen.getByLabelText('Calorias (kcal)')).toHaveValue('100')
  await user.click(await button('Desfazer'))
  expect(screen.getByLabelText('Calorias (kcal)')).toHaveValue('1000')
  await user.click(await button('Descartar alterações'))
  await user.click(await button('Fechar'))
  await user.click(await button(/Editar$/))
  expect(screen.getByLabelText('Calorias (kcal)')).toHaveValue('100')
  expect(screen.queryByText('Alterações não salvas')).not.toBeInTheDocument()
})

it('keeps the undo after a double tap on delete, and repeats once on a double tap', async () => {
  await addMeal(today(), { name: 'Bolo', kcal: 100, time: '16:00' })
  render(<Page />)
  await user.click(await button(/Editar$/))
  await user.dblClick(await button('Excluir refeição'))
  await user.click(await button('Desfazer'))
  await waitFor(async () => expect(await listMeals(today())).toHaveLength(1))
  await user.dblClick(await button(/^Repetir Bolo/))
  await screen.findByText('Registrado: Bolo')
  expect(await listMeals(today())).toHaveLength(2)
})

it('keeps the weight and macros of a recent meal picked in Total', async () => {
  const weight = { grams: 150, kcalPer100g: 128, macrosPer100g: { carbs: 28.1, protein: 2.5, fat: 0.2 } }
  await addMeal(today(), { name: 'Risoto', kcal: 0, time: '12:00', weight })
  render(<Page />)
  await user.click(await button('Registrar refeição'))
  await user.keyboard('ris')
  await user.click(within(await screen.findByRole('list', { name: 'Refeições recentes parecidas' })).getByRole('button'))
  expect(screen.getByLabelText('Peso (g)')).toHaveFocus()
  await user.keyboard('{Enter}')
  await waitFor(async () => expect(await listMeals(today())).toMatchObject([{ weight }, { weight }]))
  // One pick does not change how the next meal starts.
  await user.click(await button('Registrar refeição'))
  expect(screen.getByLabelText('Total')).toBeChecked()
})

it('moves a meal to the day before, without moving its XP', async () => {
  const yesterday = addDays(today(), -1)
  await addMeal(today(), { name: 'Janta', kcal: 700, time: '00:10' })
  const events = await listEvents()
  render(<Page />)
  await user.click(await button(/Janta.*Editar$/))
  // The keyboard stays closed until a field is chosen.
  expect(screen.getByLabelText(/^Nome/)).not.toHaveFocus()
  fireEvent.change(screen.getByLabelText('Dia', { selector: 'input' }), { target: { value: yesterday } })
  await user.click(await button('Salvar'))
  expect(await screen.findByText('Refeição passada para ontem')).toBeVisible()
  expect(await listMeals(today())).toEqual([])
  expect(await listMeals(yesterday)).toMatchObject([{ name: 'Janta', kcal: 700 }])
  expect(await listEvents()).toEqual(events)
})

it('keeps the sheet opened from the summary when midnight passes', async () => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 22, 23, 50) })
  render(<TodaySummary />)
  await user.click(await button('Registrar refeição'))
  const dialog = screen.getByRole('dialog')
  vi.setSystemTime(new Date(2026, 11, 23, 0, 1))
  act(() => void window.dispatchEvent(new Event('focus')))
  await user.type(screen.getByLabelText('Calorias (kcal)'), '300')
  expect(screen.getByRole('dialog')).toBe(dialog)
  await user.click(await button('Salvar'))
  await waitFor(async () => expect(await listMeals('2026-12-22')).toMatchObject([{ kcal: 300, time: '23:50' }]))
  vi.useRealTimers()
})

it('repeats a usual meal with one tap from the summary, until something is typed', async () => {
  await addMeal(addDays(today(), -1), { name: 'Almoço', kcal: 600, time: '' })
  render(<><TodaySummary /><ToastHost /></>)
  await user.click(await button('Registrar refeição'))
  await screen.findByRole('list', { name: 'Repetir com um toque' })
  await user.type(screen.getByLabelText('Nome (opcional)'), 'x')
  expect(screen.queryByRole('list', { name: 'Repetir com um toque' })).toBeNull()
  await user.clear(screen.getByLabelText('Nome (opcional)'))
  fireEvent.change(screen.getByLabelText('Horário'), { target: { value: '03:33' } })
  await user.click(await button('Almoço 600 kcal'))
  expect(await screen.findByText('Registrado: Almoço')).toBeVisible()
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(await listMeals(today())).toMatchObject([{ name: 'Almoço', kcal: 600, time: '03:33' }])
  await user.click(await button('Registrar refeição'))
  expect(screen.getByLabelText('Horário')).not.toHaveValue('03:33')
  await user.click(await button('Fechar'))
  await user.click(await button('Desfazer'))
  await waitFor(async () => expect(await listMeals(today())).toEqual([]))
})

it('registers several foods without closing the panel, and takes them all back with one undo', async () => {
  render(<Page />)
  await user.click(await button('Registrar refeição'))
  fireEvent.change(screen.getByLabelText('Horário'), { target: { value: '00:01' } })
  await user.type(screen.getByLabelText('Nome (opcional)'), 'Arroz')
  await user.type(screen.getByLabelText('Calorias (kcal)'), '200')
  await user.click(await button('Salvar e adicionar outro'))
  await waitFor(() => expect(screen.getByLabelText('Nome (opcional)')).toHaveValue(''))
  expect(screen.getByLabelText('Nome (opcional)')).toHaveFocus()
  expect(screen.getByLabelText('Calorias (kcal)')).toHaveValue('')
  const panel = within(screen.getByRole('dialog'))
  expect(panel.getByRole('status')).toHaveTextContent('Já registrado: Arroz 200 kcal')
  // Nothing typed yet: there is only the way out.
  expect(panel.getByRole('button', { name: 'Concluir' })).toBeInTheDocument()
  expect(panel.getByRole('button', { name: 'Salvar e adicionar outro' })).toBeDisabled()

  await user.type(screen.getByLabelText('Nome (opcional)'), 'Frango')
  await user.type(screen.getByLabelText('Calorias (kcal)'), '150{Enter}')
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  expect((await listMeals(today())).map((m) => [m.name, m.kcal, m.time])).toEqual([['Arroz', 200, '00:01'], ['Frango', 150, '00:01']])
  expect(await listEvents()).toHaveLength(2)

  expect(await screen.findByText('Registrados: 2 alimentos, 350 kcal')).toBeInTheDocument()
  // One message only: an undo of the first food alone would be confusing.
  await user.click(await button('Desfazer'))
  await waitFor(async () => expect(await listMeals(today())).toEqual([]))
  expect(await listEvents()).toEqual([])
})

it('leaves after the last food without asking for another, and keeps no draft', async () => {
  render(<Page />)
  await user.click(await button('Registrar refeição'))
  await user.type(screen.getByLabelText('Calorias (kcal)'), '200')
  await user.click(await button('Salvar e adicionar outro'))
  await user.click(await button('Concluir'))
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  expect(await listMeals(today())).toHaveLength(1)
  await user.click(await button('Registrar refeição'))
  expect(screen.getByLabelText('Calorias (kcal)')).toHaveValue('')
  expect(screen.queryByText(/Já registrado/)).not.toBeInTheDocument()
})

it('keeps what was typed when the food could not be saved', async () => {
  render(<Page />)
  await user.click(await button('Registrar refeição'))
  await user.type(screen.getByLabelText('Nome (opcional)'), 'Arroz')
  await user.click(await button('Salvar e adicionar outro'))
  expect(screen.getByRole('alert')).toHaveTextContent('Digite as calorias')
  expect(screen.getByLabelText('Calorias (kcal)')).toHaveFocus()
  expect(screen.getByLabelText('Nome (opcional)')).toHaveValue('Arroz')
  expect(await listMeals(today())).toEqual([])
})

it('keeps the undo of each meal, and corrects the time of the foods at the end', async () => {
  render(<Page />)
  const add = async (kcal: string, how: string) => {
    await user.type(screen.getByLabelText('Calorias (kcal)'), kcal)
    await user.click(await button(how))
  }
  await user.click(await button('Registrar refeição'))
  await add('200', 'Salvar e adicionar outro')
  await add('100', 'Salvar')
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  // Longer than a repeated tap.
  await new Promise((resolve) => setTimeout(resolve, 700))
  await user.click(await button('Registrar refeição'))
  await add('50', 'Salvar e adicionar outro')
  await screen.findByRole('button', { name: 'Concluir' })
  fireEvent.change(screen.getByLabelText('Horário'), { target: { value: '00:01' } })
  await user.click(await button('Concluir'))
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
  expect((await listMeals(today())).find((m) => m.kcal === 50)!.time).toBe('00:01')
  expect(screen.getByText('Registrados: 2 alimentos, 300 kcal')).toBeInTheDocument()
  expect(screen.getByText('Registrado: Refeição')).toBeInTheDocument()
})
