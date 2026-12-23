import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it } from 'vitest'
import { today } from '@/shared/lib/dates'
import { matchRoute, usePath } from '@/shared/lib/router'
import { ToastHost } from '@/shared/ui'
import { addTask, listTasks, setTaskDone } from './data'
import { addAdvance, addGoal, closeGoal, listGoals, type GoalFields } from './goals'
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
const fields = (name: string, more: Partial<GoalFields> = {}): GoalFields => ({ name, horizon: 'short', targetDay: null, targetCount: null, parentId: null, ...more })
const button = (name: string | RegExp) => screen.findByRole('button', { name })
const open = (path: string) => {
  window.location.hash = path
  render(<Planner />)
  return userEvent.setup()
}

it('creates a goal in focus, adds an advance from Hoje and undoes it', async () => {
  const user = open('/planejamento/metas')
  await user.click(await button('Nova meta'))
  await user.click(await button('Salvar'))
  expect(screen.getByText('Escreva a meta.')).toBeVisible()
  await user.type(screen.getByLabelText('Meta'), 'Ler 20 livros')
  await user.click(screen.getByRole('radio', { name: 'Longo' }))
  await user.type(screen.getByLabelText('Número a alcançar'), '20')
  await user.click(await button('Salvar'))
  expect(await screen.findByRole('region', { name: /^Longo prazo/ })).toHaveTextContent('Ler 20 livros')

  const today = render(<TodaySummary />)
  const focus = within(await within(today.container).findByRole('list', { name: 'Metas em foco' }))
  expect(focus.getByText('Nenhum avanço ainda')).toBeVisible()
  await user.click(focus.getByRole('button', { name: 'Registrar avanço em Ler 20 livros' }))
  await user.type(screen.getByLabelText('Avanço'), 'Dois de uma vez')
  await user.clear(screen.getByLabelText('Quanto somar'))
  await user.type(screen.getByLabelText('Quanto somar'), '2{Enter}')
  expect(await focus.findByText('2 de 20')).toBeVisible()
  expect(focus.getByText('Último avanço hoje')).toBeVisible()
  await user.click(await button('Desfazer'))
  expect(await focus.findByText('0 de 20')).toBeVisible()
})

it('links a task to a goal, and completing it shows up in the diary', async () => {
  const goal = await addGoal(fields('Inglês'))
  const user = open('/planejamento')
  expect(screen.queryByLabelText('Ligar a uma meta')).toBeNull()
  await user.type(await screen.findByLabelText('Nova tarefa'), 'Estudar')
  await user.selectOptions(await screen.findByLabelText('Ligar a uma meta'), 'Inglês')
  await user.click(await button('Adicionar tarefa'))
  expect(await button('Editar Estudar, meta Inglês')).toBeVisible()
  await user.click(await screen.findByRole('checkbox', { name: 'Concluir Estudar' }))
  await waitFor(async () => expect((await listGoals())[0]!.advances).toHaveLength(1))

  await user.click(await button('Editar Estudar, meta Inglês'))
  await user.selectOptions(screen.getByLabelText('Meta'), 'Sem meta')
  await user.click(await button('Salvar'))
  await waitFor(async () => expect((await listTasks(today()))[0]!.goalId).toBeNull())
  expect((await listGoals()).find((v) => v.goal.id === goal.id)!.advances).toEqual([])
})

it('edits and deletes an advance, and only shows the ones that came from tasks', async () => {
  const goal = await addGoal(fields('Correr'))
  await addAdvance(goal.id, { text: 'Corri 2 km', amount: 1, day: today() })
  await setTaskDone((await addTask({ title: 'Treino leve', day: today(), goalId: goal.id })).id, true)
  const user = open(`/planejamento/metas/${goal.id}`)
  expect(await screen.findByText(/tarefa concluída/)).toBeVisible()
  expect(screen.queryByRole('button', { name: /Treino leve/ })).toBeNull()
  await user.click(await button(/Corri 2 km/))
  await user.type(screen.getByLabelText('Avanço'), ' na praia')
  await user.click(await button('Salvar'))
  await user.click(await button(/Corri 2 km na praia/))
  await user.click(await button('Excluir'))
  await waitFor(() => expect(screen.queryByText('Corri 2 km na praia')).toBeNull())
  await user.click(await button('Desfazer'))
  expect(await screen.findByText('Corri 2 km na praia')).toBeVisible()
})

it('suggests closing at the number, celebrates, and reopens', async () => {
  const goal = await addGoal(fields('Três treinos', { targetCount: 1 }), true)
  await addAdvance(goal.id, { text: 'Fui', amount: 1, day: today() })
  const user = open(`/planejamento/metas/${goal.id}`)
  expect(await screen.findByText(/Você chegou a 1/)).toBeVisible()
  await user.click(await button('Conquistada'))
  expect(await button('Reabrir meta')).toBeVisible()
  expect(screen.queryByRole('button', { name: 'Registrar avanço' })).toBeNull()
  window.location.hash = '/planejamento/metas/historico'
  expect(await screen.findByText('Conquistada, hoje')).toBeVisible()
  await user.click(await button('Desfazer'))
  expect(await screen.findByText('Nenhuma meta encerrada')).toBeVisible()
  expect((await listGoals())[0]!.goal).toMatchObject({ status: 'active', focused: true })
})

it('forgets a goal chosen in a draft when it is closed before saving', async () => {
  const goal = await addGoal(fields('Correr'))
  const task = await addTask({ title: 'Treinar', day: today() })
  const user = open('/planejamento')
  await user.click(await button(/^Editar Treinar/))
  await user.selectOptions(await screen.findByLabelText('Meta'), 'Correr')
  await user.click(await button('Fechar'))
  await closeGoal(goal.id, 'achieved')
  await addGoal(fields('Outra'))
  await user.click(await button(/^Editar Treinar/))
  await waitFor(() => expect(screen.getByLabelText('Meta')).toHaveDisplayValue('Sem meta'))
  await user.type(screen.getByLabelText('Título'), ' hoje')
  await user.click(await button('Salvar'))
  await waitFor(async () => expect((await listTasks(today()))[0]).toMatchObject({ id: task.id, title: 'Treinar hoje', goalId: null }))
})

it('keeps the keyboard in place when closing and reopening', async () => {
  const goal = await addGoal(fields('Correr'))
  const user = open(`/planejamento/metas/${goal.id}`)
  ;(await button('Conquistada')).focus()
  await user.keyboard('{Enter}')
  await button('Reabrir meta')
  expect(screen.getByRole('heading', { name: 'Correr' })).toHaveFocus()
  await user.click(await button('Reabrir meta'))
  expect(await screen.findByText('Meta reaberta')).toBeVisible()
  await user.click(screen.getAllByRole('button', { name: 'Desfazer' }).at(-1)!)
  expect(await button('Reabrir meta')).toBeVisible()
})

it('asks which goal leaves when three are in focus, and deletes with undo', async () => {
  for (const name of ['A', 'B', 'C']) await addGoal(fields(name), true)
  const goal = await addGoal(fields('D'))
  const user = open(`/planejamento/metas/${goal.id}`)
  await user.click(await button('Pôr em foco'))
  await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'B' }))
  expect(await button('Tirar do foco')).toBeVisible()
  expect((await listGoals()).filter((v) => v.goal.focused).map((v) => v.goal.name).sort()).toEqual(['A', 'C', 'D'])
  await user.click(await button('Editar meta'))
  await user.click(await button('Excluir'))
  await waitFor(() => expect(window.location.hash).toBe('#/planejamento/metas'))
  expect(await listGoals()).toHaveLength(3)
  await user.click(await button('Desfazer'))
  await waitFor(async () => expect(await listGoals()).toHaveLength(4))
})
