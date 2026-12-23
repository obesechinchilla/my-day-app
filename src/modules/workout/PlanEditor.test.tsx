import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it } from 'vitest'
import { db, type SessionSet } from '@/shared/db'
import { blankExercise, chooseExercise, listKnownExercises, listPlans, savePlan } from './data'
import { PlanEditor } from './PlanEditor'
import { ToastHost } from '@/shared/ui'

const set = (reps: number | null, load: number | null, done = true): SessionSet => ({ reps, load, rir: null, done })

const addPast = (day: string, exerciseId: string, name: string, sets: SessionSet[], finished = true) =>
  db.workoutSessions.add({
    id: day,
    planId: 'A',
    planName: 'Treino A',
    day,
    startedAt: `${day}T10:00:00.000Z`,
    finishedAt: finished ? `${day}T11:00:00.000Z` : null,
    exercises: [{ exerciseId, name, restSeconds: null, sets }],
  })

const list = () => screen.queryByRole('list', { name: 'Exercícios parecidos' })
const options = () => within(list()!).getAllByRole('button').map((b) => b.textContent)

it('lists known exercises with the latest spelling and the last set done', async () => {
  await addPast('2025-01-01', 'a', 'Supino', [set(10, 40)])
  await addPast('2025-01-02', 'b', 'REMADA', [set(12, 30, false), set(8, 32.5)])
  await addPast('2025-01-03', 'c', 'Remada', [set(5, 99)], false)
  await savePlan({ id: 'A', name: 'A', exercises: [{ id: 'a', name: 'Supino reto', sets: '3', reps: '10', load: '' }] })
  expect(await listKnownExercises()).toEqual([
    { name: 'Supino reto', last: set(10, 40) },
    { name: 'Remada', last: set(8, 32.5) },
  ])
})

it('fills only values nobody typed', () => {
  const blank = blankExercise()
  const supino = { name: 'Supino', last: set(8, 42.5) }
  const filled = chooseExercise(blank, supino)
  expect(filled).toMatchObject({ ...blank, name: 'Supino', reps: '8', load: '42,5' })
  expect(chooseExercise({ ...blank, load: '20' }, supino)).toMatchObject({ ...blank, name: 'Supino', load: '20' })
  expect(chooseExercise(blank, { name: 'Prancha', last: set(null, null) })).toMatchObject({ ...blank, name: 'Prancha' })
  expect(chooseExercise(filled, { name: 'Remada', last: null }, filled)).toMatchObject({ ...blank, name: 'Remada' })
  expect(chooseExercise(filled, { name: 'Remada', last: null })).toMatchObject({ ...filled, name: 'Remada' })
})

it('suggests while typing, fills the last values and leaves the keyboard closed', async () => {
  await addPast('2025-01-01', 'a', 'Supino da casa', [set(8, 42.5)])
  const user = userEvent.setup()
  render(<PlanEditor />)
  const name = screen.getByLabelText('Exercício')
  await user.click(name)
  expect(list()).toBeNull()
  await user.type(name, 'supino')
  await waitFor(() => expect(options()[0]).toBe('Supino da casa'))
  expect(options()).toHaveLength(5)

  await user.click(screen.getByRole('button', { name: 'Supino da casa' }))
  expect(name).toHaveValue('Supino da casa')
  expect(screen.getByLabelText('Repetições')).toHaveValue('8')
  expect(screen.getByLabelText('Carga (kg)')).toHaveValue('42,5')
  expect(list()).toBeNull()
  expect(screen.getByRole('group', { name: /^Séries, repetições e carga/ })).toHaveFocus()
  await user.tab()
  expect(screen.getByLabelText('Séries')).toHaveFocus()
})

it('is usable with the keyboard, and keeps free text', async () => {
  const user = userEvent.setup()
  render(<PlanEditor />)
  await user.type(screen.getByLabelText('Nome da ficha'), 'A')
  const name = screen.getByLabelText('Exercício')
  await user.type(name, 'cadeira ext')
  await user.tab()
  expect(screen.getByRole('button', { name: 'Cadeira extensora' })).toHaveFocus()
  await user.keyboard('{Enter}')
  expect(name).toHaveValue('Cadeira extensora')

  await user.clear(name)
  await user.type(name, 'Cadeira do prédio')
  expect(list()).toBeNull()
  await user.click(screen.getByRole('button', { name: 'Salvar ficha' }))
  await waitFor(async () => expect((await listPlans())[0]?.exercises[0]?.name).toBe('Cadeira do prédio'))
})

it('keeps the list in place until a tap elsewhere ends, then closes it', async () => {
  const user = userEvent.setup()
  render(<PlanEditor />)
  await user.type(screen.getByLabelText('Exercício'), 'rosca')
  const add = screen.getByRole('button', { name: 'Adicionar exercício' })
  await user.pointer({ keys: '[MouseLeft>]', target: add })
  expect(screen.getByLabelText('Exercício')).not.toHaveFocus()
  // Longer than the wait after a tap: the finger is still down.
  await new Promise((resolve) => setTimeout(resolve, 200))
  expect(list()).toBeInTheDocument()
  await user.pointer({ keys: '[/MouseLeft]', target: add })
  expect(screen.getAllByLabelText('Exercício')).toHaveLength(2)
  await waitFor(() => expect(list()).toBeNull())
})

it('suggests in an exercise just added, only for it', async () => {
  const user = userEvent.setup()
  render(<PlanEditor />)
  await user.type(screen.getByLabelText('Exercício'), 'rosca')
  await user.click(screen.getByRole('button', { name: 'Adicionar exercício' }))
  await user.keyboard('puxada')
  await waitFor(() => expect(screen.getAllByRole('list', { name: 'Exercícios parecidos' })).toHaveLength(1))
  expect(options()[0]).toBe('Puxada frontal')
})

it.each(['Salvar ficha', 'Descartar alterações', 'Excluir ficha'])('drops the undo of a removed exercise after "%s"', async (action) => {
  const exercise = { name: 'Supino', sets: '3', reps: '10', load: '' }
  await savePlan({ id: 'A', name: 'A', exercises: [{ ...exercise, id: 'a' }, { ...exercise, id: 'b' }] })
  const user = userEvent.setup()
  render(<><PlanEditor plan={(await listPlans())[0]!} /><ToastHost /></>)
  await user.click(screen.getByRole('button', { name: 'Remover exercício 2' }))
  expect(screen.getByText('Exercício removido')).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: action }))
  await screen.findByText(/^(Ficha salva|Alterações descartadas|Ficha excluída)$/)
  expect(screen.queryByText('Exercício removido')).toBeNull()
  expect(localStorage.getItem('draft:workout-plan:A')).toBeNull()
})

it('starts another exercise clean when it takes the place of a saved one, even with a double tap', async () => {
  await savePlan({ id: 'A', name: 'A', exercises: [{ id: 'a', name: 'Leg press 45°', sets: '3', reps: '12', load: '100' }] })
  const user = userEvent.setup()
  render(<PlanEditor plan={(await listPlans())[0]!} />)
  const name = screen.getByLabelText('Exercício')
  await user.clear(name)
  await user.type(name, 'cadeira ext')
  await user.click(await screen.findByRole('button', { name: 'Cadeira extensora' }))
  expect(screen.getByLabelText('Carga (kg)')).toHaveValue('')
  const save = screen.getByRole('button', { name: 'Salvar ficha' })
  fireEvent.click(save)
  fireEvent.click(save)
  await waitFor(async () => expect((await listPlans())[0]!.exercises[0]!.name).toBe('Cadeira extensora'))
  expect((await listPlans())[0]!.exercises[0]!.id).not.toBe('a')
})

it('does not save a half written plan on the return key', async () => {
  const user = userEvent.setup()
  render(<PlanEditor />)
  await user.type(screen.getByLabelText('Nome da ficha'), 'Treino A{Enter}')
  await user.type(screen.getByLabelText('Exercício'), 'Supino{Enter}')
  expect(document.body).toHaveFocus()
  expect(await listPlans()).toEqual([])
})
