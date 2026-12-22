import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it } from 'vitest'
import { listEvents } from '@/shared/gamification'
import { addDays, today } from '@/shared/lib/dates'
import { matchRoute, usePath } from '@/shared/lib/router'
import { ToastHost } from '@/shared/ui'
import { addTask, listTasks } from './data'
import { Screen } from './Screen'
import { TodaySummary } from './TodaySummary'

function Planner() {
  return (
    <>
      <Screen path={matchRoute(usePath(), '/planejamento') ?? []} />
      <ToastHost />
    </>
  )
}
const openList = () => screen.findByRole('list', { name: 'Tarefas em aberto' })
const doneList = () => screen.findByRole('list', { name: 'Tarefas concluídas' })

it('adds with Enter, keeps focus, completes and reopens', async () => {
  const user = userEvent.setup()
  render(<Planner />)
  const field = screen.getByLabelText('Nova tarefa')
  await user.type(field, 'Comprar pão{Enter}')
  expect(field).toHaveValue('')
  expect(field).toHaveFocus()
  await user.type(field, '  {Enter}')

  await user.click(within(await openList()).getByRole('checkbox', { name: 'Concluir Comprar pão' }))
  const checkbox = within(await doneList()).getByRole('checkbox', { name: 'Concluir Comprar pão' })
  expect(checkbox).toBeChecked()
  expect(await listEvents()).toHaveLength(1)

  await user.click(checkbox)
  expect(within(await openList()).getByRole('checkbox')).not.toBeChecked()
  expect(await listEvents()).toHaveLength(0)
  expect(await listTasks(today())).toHaveLength(1)
})

it('adds with a time and keeps the draft', async () => {
  const user = userEvent.setup()
  const { unmount } = render(<Planner />)
  await user.click(screen.getByRole('button', { name: 'Definir horário' }))
  await user.type(screen.getByLabelText('Horário'), '09:30')
  await user.type(screen.getByLabelText('Nova tarefa'), 'Dentista')
  unmount()
  render(<Planner />)
  expect(screen.getByLabelText('Horário')).toHaveValue('09:30')
  await user.click(screen.getByRole('button', { name: 'Adicionar tarefa' }))
  expect(await screen.findByText('09:30')).toBeVisible()
  expect(screen.queryByLabelText('Horário')).toBeNull()
})

it('edits, validates, deletes and undoes', async () => {
  const user = userEvent.setup()
  await addTask({ title: 'Ligar', day: today() })
  render(<Planner />)
  await user.click(await screen.findByRole('button', { name: 'Editar Ligar' }))
  const title = screen.getByLabelText('Título')
  await user.clear(title)
  await user.click(screen.getByRole('button', { name: 'Salvar' }))
  expect(screen.getByRole('alert')).toBeVisible()
  await user.type(title, 'Ligar para Ana')
  await user.type(screen.getByLabelText('Horário (opcional)'), '14:00')
  await user.click(screen.getByRole('button', { name: 'Salvar' }))

  await user.click(await screen.findByRole('button', { name: /Editar Ligar para Ana/ }))
  expect(screen.getByLabelText('Horário (opcional)')).toHaveValue('14:00')
  await user.click(screen.getByRole('button', { name: 'Excluir' }))
  expect(await screen.findByText('Nada planejado para hoje')).toBeVisible()
  await user.click(screen.getByRole('button', { name: 'Desfazer' }))
  expect(await screen.findByText('Ligar para Ana')).toBeVisible()
})

it('moves to tomorrow, with undo, and switches days', async () => {
  const user = userEvent.setup()
  await addTask({ title: 'Estudar', day: today() })
  render(<Planner />)
  await user.click(await screen.findByRole('button', { name: 'Passar para amanhã: Estudar' }))
  await screen.findByText('Tarefa movida para amanhã')
  await user.click(screen.getByRole('button', { name: 'Próximo dia' }))
  expect(await screen.findByRole('button', { name: 'Passar para o dia seguinte: Estudar' })).toBeVisible()
  expect(window.location.hash).toBe(`#/planejamento/${addDays(today(), 1)}`)
  await user.click(screen.getByRole('button', { name: 'Desfazer' }))
  await user.click(screen.getByRole('button', { name: 'Voltar para hoje' }))
  expect(await screen.findByRole('button', { name: 'Passar para amanhã: Estudar' })).toBeVisible()
})

it('brings tasks from earlier days to today', async () => {
  const user = userEvent.setup()
  const past = addDays(today(), -3)
  await addTask({ title: 'Antiga', day: past })
  await addTask({ title: 'Outra', day: addDays(today(), -1) })
  render(<Planner />)
  const block = await screen.findByRole('region', { name: 'De dias anteriores' })
  expect(block).toHaveTextContent('2 tarefas')
  await user.click(within(block).getByRole('button'))
  await waitFor(async () => expect(within(await openList()).getAllByRole('listitem')).toHaveLength(2))
  expect(screen.queryByRole('region', { name: 'De dias anteriores' })).toBeNull()
  await user.click(screen.getByRole('button', { name: 'Desfazer' }))
  await waitFor(async () => expect(await listTasks(past)).toHaveLength(1))
})

it('completes from the summary', async () => {
  const user = userEvent.setup()
  for (const title of ['a', 'b', 'c', 'd']) await addTask({ title, day: today() })
  render(<TodaySummary />)
  expect(await screen.findByText('0 de 4 concluídas')).toBeVisible()
  expect(screen.getByText('e mais 1 tarefa')).toBeVisible()
  await user.click(screen.getAllByRole('checkbox')[0]!)
  expect(await screen.findByText('1 de 4 concluídas')).toBeVisible()
  expect(screen.getAllByRole('checkbox')).toHaveLength(3)
})
