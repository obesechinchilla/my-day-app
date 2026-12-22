import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, it } from 'vitest'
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
  await user.keyboard('Almoço{Enter}')
  expect(screen.getByRole('alert')).toHaveTextContent('Digite as calorias')
  expect(screen.getByLabelText('Calorias (kcal)')).toHaveFocus()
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
