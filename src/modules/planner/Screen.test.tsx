import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it, vi } from 'vitest'
import { listEvents } from '@/shared/gamification'
import { addDays, today } from '@/shared/lib/dates'
import { matchRoute, usePath } from '@/shared/lib/router'
import { ToastHost } from '@/shared/ui'
import { addRepeat, addTask, listTasks } from './data'
import { EVERY_DAY } from './repeats'
import { DayChoice } from './DayChoice'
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
  expect(within(block).getAllByRole('listitem').map((row) => row.textContent)).toEqual(['AntigaHoje', 'OutraHoje'])
  await user.click(within(block).getByRole('button', { name: 'Trazer todas para hoje' }))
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

it('brings one earlier task, and lists up to five', async () => {
  const user = userEvent.setup()
  for (let n = 1; n <= 7; n++) await addTask({ title: `T${n}`, day: addDays(today(), -n) })
  render(<Planner />)
  const block = await screen.findByRole('region', { name: 'De dias anteriores' })
  expect(within(block).getAllByRole('listitem')).toHaveLength(5)
  expect(within(block).getByText('e mais 2 tarefas')).toBeVisible()
  await user.click(within(block).getByRole('button', { name: 'Trazer para hoje: T7' }))
  expect(await screen.findByText('Tarefa movida para hoje')).toBeVisible()
  expect((await listTasks(today())).map((t) => t.title)).toEqual(['T7'])
  expect(await within(block).findByText('e mais 1 tarefa')).toBeVisible()
})

it('ignores a double tap that lands on the next task', async () => {
  for (const title of ['a', 'b']) await addTask({ title, day: today() })
  render(<TodaySummary />)
  fireEvent.click(await screen.findByRole('checkbox', { name: 'Concluir a' }), { detail: 1 })
  expect(await screen.findByText('1 de 2 concluídas')).toBeVisible()
  const next = screen.getByRole('checkbox', { name: 'Concluir b' })
  fireEvent.click(next, { detail: 2 })
  await new Promise((resolve) => setTimeout(resolve, 450))
  expect(screen.getByText('1 de 2 concluídas')).toBeVisible()
  expect(next).not.toHaveFocus()
  fireEvent.click(next, { detail: 1 })
  expect(await screen.findByText('Tudo feito por hoje!')).toBeVisible()
})

it('moves the focus to the next task when completing with the keyboard', async () => {
  const user = userEvent.setup()
  for (const title of ['a', 'b']) await addTask({ title, day: today() })
  render(<Planner />)
  ;(await screen.findByRole('checkbox', { name: 'Concluir a' })).focus()
  await user.keyboard(' ')
  await waitFor(() => expect(screen.getByRole('checkbox', { name: 'Concluir b' })).toHaveFocus())
  expect(within(await doneList()).getByText('a')).toBeVisible()
})

it('undoes a completion from the summary, and counts earlier tasks', async () => {
  const user = userEvent.setup()
  await addTask({ title: 'Ler', day: today() })
  await addTask({ title: 'Antiga', day: addDays(today(), -1) })
  render(
    <>
      <TodaySummary />
      <ToastHost />
    </>,
  )
  expect(await screen.findByText('1 tarefa de dias anteriores')).toBeVisible()
  await user.click(screen.getByRole('checkbox', { name: 'Concluir Ler' }))
  await user.click(await screen.findByRole('button', { name: 'Desfazer' }))
  expect(await screen.findByText('0 de 1 concluída')).toBeVisible()
  expect(await listEvents()).toEqual([])
})

it('warns about edits left unsaved and discards them', async () => {
  const user = userEvent.setup()
  await addTask({ title: 'Dentista', day: today() })
  render(<Planner />)
  const open = async () => user.click(await screen.findByRole('button', { name: 'Editar Dentista' }))
  await open()
  await user.type(screen.getByLabelText('Título'), ' às 10')
  expect(screen.queryByText('Alterações não salvas')).toBeNull()
  await user.click(screen.getByRole('button', { name: 'Fechar' }))

  await open()
  expect(screen.getByText('Alterações não salvas')).toBeVisible()
  expect(screen.getByLabelText('Título')).toHaveValue('Dentista às 10')
  await user.click(screen.getByRole('button', { name: 'Descartar alterações' }))
  expect(screen.getByLabelText('Título')).toHaveValue('Dentista')
  expect(screen.queryByText('Alterações não salvas')).toBeNull()
  await user.click(screen.getByRole('button', { name: 'Fechar' }))
  await open()
  expect(screen.queryByText('Alterações não salvas')).toBeNull()
})

it('keeps the undo when Excluir is tapped twice', async () => {
  const user = userEvent.setup()
  await addTask({ title: 'Ler', day: today() })
  render(<Planner />)
  await user.click(await screen.findByRole('button', { name: 'Editar Ler' }))
  const remove = screen.getByRole('button', { name: 'Excluir' })
  fireEvent.click(remove)
  fireEvent.click(remove)
  await user.click(await screen.findByRole('button', { name: 'Desfazer' }))
  await waitFor(async () => expect(await listTasks(today())).toHaveLength(1))
})

it('says when the task moved to a day where it already repeats', async () => {
  const user = userEvent.setup()
  await addRepeat({ title: 'Ler', day: today() }, EVERY_DAY)
  render(<Planner />)
  await user.click(await screen.findByRole('button', { name: 'Passar para amanhã: Ler' }))
  expect(await screen.findByText('Amanhã ela já se repete. Ficaram duas.')).toBeVisible()
  expect(screen.getByRole('button', { name: 'Desfazer' })).toBeVisible()
})

it('follows midnight also when opened on a day that became today', async () => {
  window.location.hash = `/planejamento/${today()}`
  render(<Screen path={[today()]} />)
  await waitFor(() => expect(window.location.hash).toBe('#/planejamento'))
})

it('completes and edits a task of an earlier day right there', async () => {
  const user = userEvent.setup()
  await addTask({ title: 'Trocar a lâmpada', day: addDays(today(), -3) })
  render(<Planner />)
  await user.click(await screen.findByRole('button', { name: 'Editar Trocar a lâmpada' }))
  expect(screen.getByRole('dialog', { name: 'Editar tarefa' })).toBeVisible()
  await user.click(screen.getByRole('button', { name: 'Fechar' }))
  await user.click(screen.getByRole('checkbox', { name: 'Concluir Trocar a lâmpada' }))
  expect(await screen.findByText('Tarefa concluída')).toBeVisible()
  await waitFor(() => expect(screen.queryByRole('region', { name: 'De dias anteriores' })).toBeNull())
  expect(await listEvents()).toHaveLength(1)
  await user.click(screen.getByRole('button', { name: 'Desfazer' }))
  expect(await screen.findByRole('checkbox', { name: 'Concluir Trocar a lâmpada' })).toBeVisible()
  expect(await listEvents()).toEqual([])
})

it('moves only one task with a double tap', async () => {
  for (const title of ['Um', 'Dois']) await addTask({ title, day: today() })
  render(<Planner />)
  const first = () => screen.getAllByRole('button', { name: /^Passar para amanhã/ })[0]!
  await screen.findByRole('button', { name: 'Passar para amanhã: Dois' })
  fireEvent.click(first())
  await waitFor(() => expect(screen.getAllByRole('button', { name: /^Passar para amanhã/ })).toHaveLength(1))
  fireEvent.click(first())
  await new Promise((r) => setTimeout(r, 50))
  expect(await listTasks(today())).toHaveLength(1)
})

it('adds a task for today from the summary', async () => {
  const user = userEvent.setup()
  render(<TodaySummary />)
  await user.click(await screen.findByRole('button', { name: 'Adicionar tarefa' }))
  expect(screen.getByLabelText('Nova tarefa')).toHaveFocus()
  await user.keyboard('Comprar pão{Enter}')
  expect(await screen.findByRole('checkbox', { name: 'Concluir Comprar pão' })).toBeInTheDocument()
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  expect(await listTasks(today())).toHaveLength(1)
})

it('adds for tomorrow from the summary, and goes back to today for the next one', async () => {
  const user = userEvent.setup()
  render(
    <>
      <TodaySummary />
      <ToastHost />
    </>,
  )
  const add = async () => user.click(await screen.findByRole('button', { name: 'Adicionar tarefa' }))
  await add()
  expect(screen.queryByRole('group', { name: 'Dia da tarefa' })).toBeNull()
  await user.keyboard('Comprar pão')
  expect(screen.getByRole('button', { name: 'Hoje' })).toHaveAttribute('aria-pressed', 'true')
  await user.click(screen.getByRole('button', { name: 'Amanhã' }))
  await user.type(screen.getByLabelText('Nova tarefa'), '{Enter}')
  expect(await screen.findByText('Tarefa adicionada para amanhã')).toBeVisible()
  expect(await listTasks(today())).toEqual([])
  expect((await listTasks(addDays(today(), 1))).map((t) => t.title)).toEqual(['Comprar pão'])
  await add()
  await user.keyboard('x')
  expect(screen.getByRole('button', { name: 'Hoje' })).toHaveAttribute('aria-pressed', 'true')
})

it('adds for another day, which then shows in the next days', async () => {
  const user = userEvent.setup()
  const later = addDays(today(), 22)
  render(<Planner />)
  await user.type(screen.getByLabelText('Nova tarefa'), 'Dentista')
  await user.click(screen.getByRole('button', { name: 'Outro dia' }))
  const field = screen.getByLabelText('Data')
  expect(field).toHaveFocus()
  fireEvent.change(field, { target: { value: '' } })
  fireEvent.submit(field)
  expect(await screen.findByText('Escolha hoje ou um dia à frente.')).toBeVisible()
  fireEvent.change(field, { target: { value: later } })
  await user.click(screen.getByRole('button', { name: 'Adicionar tarefa' }))
  const block = await screen.findByRole('region', { name: 'Próximos dias' })
  expect(within(block).getByRole('button', { name: /^Editar Dentista, / })).toBeVisible()
  expect(screen.queryByLabelText('Data')).toBeNull()

  await user.click(within(block).getByRole('button', { name: 'Trazer para hoje: Dentista' }))
  await waitFor(() => expect(screen.queryByRole('region', { name: 'Próximos dias' })).toBeNull())
  expect(await listTasks(today())).toHaveLength(1)
  await user.click(screen.getByRole('button', { name: 'Desfazer' }))
  await waitFor(async () => expect(await listTasks(later)).toHaveLength(1))
})

it('never adds to a day that is over because of an old draft, and keeps a day still to come', async () => {
  const draft = (day: string) => localStorage.setItem('draft:planner.new', JSON.stringify({ title: 'Ler', time: '', day }))
  draft(addDays(today(), -2))
  const old = render(<Planner />)
  expect(screen.getByRole('button', { name: 'Hoje' })).toHaveAttribute('aria-pressed', 'true')
  old.unmount()
  draft(addDays(today(), 9))
  render(<Planner />)
  expect(screen.getByLabelText('Data')).toHaveValue(addDays(today(), 9))
})

it('adds to the day on screen when it is not today', async () => {
  const user = userEvent.setup()
  const friday = addDays(today(), 4)
  window.location.hash = `/planejamento/${friday}`
  render(<Planner />)
  await user.type(screen.getByLabelText('Nova tarefa'), 'Ler')
  expect(screen.queryByRole('group', { name: 'Dia da tarefa' })).toBeNull()
  await user.keyboard('{Enter}')
  await waitFor(async () => expect(await listTasks(friday)).toHaveLength(1))
})

it('starts a repeating task on the chosen day', async () => {
  const user = userEvent.setup()
  render(<Planner />)
  await user.type(screen.getByLabelText('Nova tarefa'), 'Correr')
  await user.click(screen.getByRole('button', { name: 'Amanhã' }))
  await user.click(screen.getByRole('button', { name: 'Repetir' }))
  await user.click(screen.getByRole('button', { name: 'Todo dia' }))
  await user.click(screen.getByRole('button', { name: 'Adicionar tarefa' }))
  expect(await screen.findByText('Repete todo dia, a partir de amanhã')).toBeVisible()
})

it('forgets the chosen day with the title, and never saves another day without a date', async () => {
  const user = userEvent.setup()
  render(<Planner />)
  const title = screen.getByLabelText('Nova tarefa')
  await user.type(title, 'x')
  await user.click(screen.getByRole('button', { name: 'Amanhã' }))
  await user.clear(title)
  await user.type(title, 'Comprar pão')
  expect(screen.getByRole('button', { name: 'Hoje' })).toHaveAttribute('aria-pressed', 'true')
  await user.click(screen.getByRole('button', { name: 'Outro dia' }))
  await user.click(screen.getByRole('button', { name: 'Adicionar tarefa' }))
  expect(await screen.findByText('Escolha hoje ou um dia à frente.')).toBeVisible()
  expect(await listTasks(today())).toEqual([])
})

it('offers today as well when the panel was opened before midnight', () => {
  const onChange = vi.fn()
  render(<DayChoice day={addDays(today(), -1)} value={today()} other={false} error={null} onChange={onChange} />)
  expect(screen.getAllByRole('button').map((b) => b.textContent)).toEqual(['Ontem', 'Hoje', 'Amanhã', 'Outro dia'])
  expect(screen.getByRole('button', { name: 'Hoje' })).toHaveAttribute('aria-pressed', 'true')
})
