import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { db } from '@/shared/db'
import { matchRoute, usePath } from '@/shared/lib/router'
import { ToastHost } from '@/shared/ui'
import { addRepeat, addTask, createOccurrences, listTasks } from './data'
import { EVERY_DAY } from './repeats'
import { Screen } from './Screen'
import { TodaySummary } from './TodaySummary'

// A Tuesday.
const TODAY = '2026-12-22'
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 22, 9) })
})
afterEach(() => vi.useRealTimers())

function Planner() {
  return (
    <>
      <Screen path={matchRoute(usePath(), '/planejamento') ?? []} />
      <ToastHost />
    </>
  )
}

it('creates a repeating task that comes back the next day', async () => {
  const user = userEvent.setup()
  render(<Planner />)
  await user.type(screen.getByLabelText('Nova tarefa'), 'Ler')
  await user.click(screen.getByRole('button', { name: 'Repetir' }))
  await user.click(screen.getByRole('button', { name: 'Dias úteis' }))
  expect(screen.getByRole('button', { name: 'sexta-feira' })).toHaveAttribute('aria-pressed', 'true')
  await user.click(screen.getByRole('button', { name: 'quinta-feira' }))
  await user.click(screen.getByRole('button', { name: 'Adicionar tarefa' }))
  expect(await screen.findByRole('button', { name: 'Editar Ler, repete seg., ter., qua. e sex.' })).toBeVisible()
  expect(screen.queryByRole('group', { name: 'Repetir nos dias' })).toBeNull()
  await user.click(screen.getByRole('checkbox', { name: 'Concluir Ler' }))
  await user.click(screen.getByRole('button', { name: 'Próximo dia' }))
  await waitFor(() => expect(screen.getByRole('checkbox', { name: 'Concluir Ler' })).not.toBeChecked())
})

it('says when the first one comes if it is not on this day', async () => {
  const user = userEvent.setup()
  render(<Planner />)
  await user.click(screen.getByRole('button', { name: 'Repetir' }))
  await user.click(screen.getByRole('button', { name: 'quarta-feira' }))
  await user.type(screen.getByLabelText('Nova tarefa'), 'Feira{Enter}')
  expect(await screen.findByText('Repete qua., a partir de amanhã')).toBeVisible()
  expect(await listTasks(TODAY)).toEqual([])
})

it('keeps old drafts, and asks for a weekday instead of quietly not repeating', async () => {
  localStorage.setItem('draft:planner.new', JSON.stringify({ title: 'Antigo', time: '' }))
  const user = userEvent.setup()
  render(<Planner />)
  await user.click(screen.getByRole('button', { name: 'Repetir' }))
  await user.click(screen.getByRole('button', { name: 'Adicionar tarefa' }))
  expect(screen.getByRole('alert')).toHaveTextContent('Escolha pelo menos um dia')
  expect(await db.tasks.count()).toBe(0)
  await user.click(screen.getByRole('button', { name: 'Repetir' }))
  await user.click(screen.getByRole('button', { name: 'Adicionar tarefa' }))
  expect(await screen.findByRole('button', { name: 'Editar Antigo' })).toBeVisible()
  expect(await db.taskRepeats.count()).toBe(0)
})

it('never shows the empty message before the occurrences appear', async () => {
  await addRepeat({ title: 'Ler', day: TODAY }, EVERY_DAY)
  const seen: string[] = []
  const observer = new MutationObserver(() => seen.push(document.body.textContent ?? ''))
  observer.observe(document.body, { childList: true, subtree: true })
  render(<><Planner /><TodaySummary /></>)
  expect(await screen.findByText('0 de 1 concluída')).toBeVisible()
  await screen.findByRole('list', { name: 'Tarefas em aberto' })
  observer.disconnect()
  expect(seen.join()).not.toMatch(/Nada planejado|Dia livre/)
  expect(await db.tasks.count()).toBe(1)
})

it('creates the next occurrence when midnight passes with the app open', async () => {
  await addRepeat({ title: 'Ler', day: TODAY }, EVERY_DAY)
  render(<Planner />)
  await screen.findByRole('checkbox', { name: 'Concluir Ler' })
  vi.setSystemTime(new Date(2026, 11, 23, 0, 1))
  act(() => void window.dispatchEvent(new Event('focus')))
  await waitFor(async () => expect(await listTasks('2026-12-23')).toHaveLength(1))
  expect(await screen.findByRole('checkbox', { name: 'Concluir Ler' })).toBeVisible()
  expect(screen.queryByRole('region', { name: 'De dias anteriores' })).toBeNull()
})

it('edits this day or the next ones, then stops with undo', async () => {
  const user = userEvent.setup()
  await addRepeat({ title: 'Ler', day: TODAY }, EVERY_DAY)
  await createOccurrences('2026-12-23')
  render(<Planner />)
  const edit = async (title: string) => {
    await user.click(await screen.findByRole('button', { name: /^Editar/ }))
    const field = screen.getByLabelText('Título')
    await user.clear(field)
    await user.type(field, title)
  }
  await edit('Hoje só')
  expect(screen.getByRole('radio', { name: 'Só este dia' })).toBeChecked()
  await user.click(screen.getByRole('button', { name: 'Salvar' }))
  await screen.findByRole('checkbox', { name: 'Concluir Hoje só' })
  expect((await listTasks('2026-12-23'))[0]!.title).toBe('Ler')

  await edit('Sempre')
  await user.click(screen.getByRole('radio', { name: 'Este e os próximos' }))
  await user.click(screen.getByRole('button', { name: 'Todo dia' }))
  await user.click(screen.getByRole('button', { name: 'Salvar' }))
  expect(screen.getByRole('alert')).toHaveTextContent('Escolha um dia')
  await user.click(screen.getByRole('button', { name: 'Dias úteis' }))
  await user.click(screen.getByRole('button', { name: 'Salvar' }))
  await user.click(await screen.findByRole('button', { name: 'Editar Sempre, repete nos dias úteis' }))
  expect((await listTasks('2026-12-23'))[0]!.title).toBe('Sempre')

  await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Parar de repetir' }))
  expect(await screen.findByText('Nada planejado para hoje')).toBeVisible()
  await user.click(screen.getByRole('button', { name: 'Desfazer' }))
  expect(await screen.findByRole('button', { name: 'Editar Sempre, repete nos dias úteis' })).toBeVisible()
})

it('turns a single task into a repeating one', async () => {
  const user = userEvent.setup()
  await addTask({ title: 'Regar', day: TODAY })
  render(<Planner />)
  await user.click(await screen.findByRole('button', { name: 'Editar Regar' }))
  const dialog = within(screen.getByRole('dialog'))
  await user.click(dialog.getByRole('button', { name: 'Repetir' }))
  await user.click(dialog.getByRole('button', { name: 'Todo dia' }))
  await user.click(dialog.getByRole('button', { name: 'Salvar' }))
  expect(await screen.findByRole('button', { name: 'Editar Regar, repete todo dia' })).toBeVisible()
  expect(await listTasks(TODAY)).toHaveLength(1)
})
