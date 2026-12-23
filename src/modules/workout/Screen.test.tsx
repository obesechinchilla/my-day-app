import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it, vi } from 'vitest'
import { db } from '@/shared/db'
import { listEvents } from '@/shared/gamification'
import { isPlaceKept } from '@/shared/lib/keepPlace'
import { matchRoute, navigate, usePath } from '@/shared/lib/router'
import { clearToasts, ToastHost } from '@/shared/ui'
import { finishWorkout, listPlans, listSessions, savePlan, startWorkout, updateSet } from './data'
import { Screen } from './Screen'
import { TodaySummary } from './TodaySummary'

function TestApp() {
  const path = usePath()
  return (
    <>
      <Screen key={path} path={matchRoute(path, '/academia') ?? []} />
      <ToastHost />
    </>
  )
}

function open(path = '/academia') {
  window.location.hash = path
  render(<TestApp />)
  return userEvent.setup()
}

const plan = { id: 'A', name: 'Treino A', exercises: [{ id: 'e', name: 'Supino', sets: '2', reps: '10', load: '40' }] }

it('creates a plan, starts it, marks a set, finishes and undoes', async () => {
  const user = open()
  await user.click(await screen.findByRole('button', { name: 'Nova ficha' }))
  await user.type(await screen.findByLabelText('Nome da ficha'), 'Treino A')
  await user.type(screen.getByLabelText('Exercício'), 'Supino')
  await user.type(screen.getByLabelText('Carga (kg)'), '42,5')
  await user.click(screen.getByRole('button', { name: 'Salvar ficha' }))

  await user.click(await screen.findByRole('button', { name: 'Começar Treino A' }))
  const load = await screen.findByLabelText('Carga em kg, série 1 de Supino')
  expect(load).toHaveValue('42,5')

  await user.click(screen.getByRole('button', { name: 'Concluir treino' }))
  expect(await screen.findByText('Marque pelo menos uma série para concluir')).toBeInTheDocument()

  await user.clear(load)
  await user.type(load, '37,5')
  const done = screen.getByRole('button', { name: 'Feita, série 1 de Supino' })
  await user.click(done)
  await waitFor(() => expect(done).toHaveAttribute('aria-pressed', 'true'))
  await user.click(screen.getByRole('button', { name: 'Concluir treino' }))

  expect(await screen.findByRole('heading', { name: 'Treinos recentes' })).toBeInTheDocument()
  expect((await listSessions())[0]!.exercises[0]!.sets[0]).toEqual({ reps: 10, load: 37.5, rir: null, done: true })
  expect(await listEvents()).toHaveLength(1)

  await user.click(screen.getByRole('button', { name: 'Desfazer' }))
  expect(await screen.findByRole('button', { name: 'Concluir treino' })).toBeInTheDocument()
  expect(await listEvents()).toEqual([])
})

it('restores an invalid number when leaving the field', async () => {
  await savePlan(plan)
  const user = open()
  await user.click(await screen.findByRole('button', { name: 'Começar Treino A' }))
  const reps = await screen.findByLabelText('Repetições, série 1 de Supino')
  await user.type(reps, 'x')
  expect(reps).toBeInvalid()
  await user.tab()
  expect(reps).toHaveValue('10')
})

it('keeps the plan draft, reorders, and undoes a removal', async () => {
  const user = open('/academia/ficha/nova')
  await user.type(await screen.findByLabelText('Exercício'), 'Supino')
  await user.click(screen.getByRole('button', { name: 'Adicionar exercício' }))
  await user.keyboard('Remada')
  await user.click(screen.getByRole('button', { name: 'Mover exercício 2 para cima' }))
  const names = () => screen.queryAllByLabelText<HTMLInputElement>('Exercício').map((e) => e.value)
  expect(names()).toEqual(['Remada', 'Supino'])

  await user.click(screen.getByRole('button', { name: 'Remover exercício 1' }))
  expect(names()).toEqual(['Supino'])
  await user.click(screen.getByRole('button', { name: 'Desfazer' }))
  expect(names()).toEqual(['Remada', 'Supino'])

  navigate('/academia')
  await user.click(await screen.findByRole('button', { name: 'Nova ficha' }))
  await screen.findByLabelText('Nome da ficha')
  expect(names()).toEqual(['Remada', 'Supino'])

  await user.click(screen.getByRole('button', { name: 'Salvar ficha' }))
  await waitFor(() => expect(screen.getByLabelText('Nome da ficha')).toHaveFocus())
  expect(await listPlans()).toEqual([])
})

it('summarises the workout in progress on "Hoje"', async () => {
  render(<TodaySummary />)
  expect(await screen.findByText('Seus treinos aparecem aqui')).toBeInTheDocument()
  await savePlan(plan)
  await startWorkout('A')
  expect(await screen.findByText('0 de 2 séries')).toBeInTheDocument()
})

it('says how many sets were marked when some were not', async () => {
  await savePlan(plan)
  const { session } = (await startWorkout('A'))!
  await updateSet(session.id, 'e', 0, { done: true })
  const user = open(`/academia/treino/${session.id}`)
  await user.click(await screen.findByRole('button', { name: 'Concluir treino' }))
  expect(await screen.findByText('Treino concluído, 1 de 2 séries marcadas')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Desfazer' })).toBeInTheDocument()
})

it('refuses to unmark the only done set of a finished workout', async () => {
  await savePlan(plan)
  const { session } = (await startWorkout('A'))!
  await updateSet(session.id, 'e', 1, { done: true })
  await finishWorkout(session.id)
  const user = open(`/academia/treino/${session.id}`)
  const done = await screen.findByRole('button', { name: 'Feita, série 2 de Supino' })
  await user.click(done)
  expect(await screen.findByText(/^O treino precisa de uma série feita/)).toBeInTheDocument()
  expect(done).toHaveAttribute('aria-pressed', 'true')
  await user.click(screen.getByRole('button', { name: 'Remover última série de Supino' }))
  // The same message again takes the place of the first, so it is looked up on each try.
  await waitFor(() => expect(screen.getByText(/^O treino precisa de uma série feita/)).toBeInTheDocument())
  expect((await listSessions())[0]!.exercises[0]!.sets).toHaveLength(2)
  expect(await listEvents()).toHaveLength(1)
})

it('keeps the undo of a discarded workout while another is under way', async () => {
  await savePlan(plan)
  const first = (await startWorkout('A'))!.session
  await updateSet(first.id, 'e', 0, { done: true })
  const user = open(`/academia/treino/${first.id}`)
  await user.click(await screen.findByRole('button', { name: 'Descartar treino' }))
  await screen.findByText('Treino descartado')
  const second = (await startWorkout('A'))!.session
  await updateSet(second.id, 'e', 0, { done: true })

  await user.click(screen.getByRole('button', { name: 'Desfazer' }))
  await screen.findByText('Conclua primeiro o treino em andamento')
  await finishWorkout(second.id)
  await user.click(screen.getByRole('button', { name: 'Desfazer' }))
  await waitFor(async () => expect((await listSessions()).map((s) => s.id)).toContain(first.id))
})

it('explains the values of a plan only when editing it', async () => {
  await savePlan(plan)
  open('/academia/ficha/A')
  expect(await screen.findByText(/^Repetições e carga valem só no primeiro treino/)).toBeInTheDocument()
  navigate('/academia/ficha/nova')
  expect(await screen.findByRole('heading', { name: 'Nova ficha' })).toBeInTheDocument()
  expect(screen.queryByText(/^Repetições e carga valem/)).toBeNull()
})

it('offers a discarded workout again when the one that was in the way ends', async () => {
  await savePlan(plan)
  const first = (await startWorkout('A'))!.session
  await updateSet(first.id, 'e', 0, { done: true })
  const user = open(`/academia/treino/${first.id}`)
  await user.click(await screen.findByRole('button', { name: 'Descartar treino' }))
  await screen.findByText('Treino descartado')
  const second = (await startWorkout('A'))!.session
  await updateSet(second.id, 'e', 0, { done: true })
  await user.click(screen.getByRole('button', { name: 'Desfazer' }))
  await screen.findByText('Conclua primeiro o treino em andamento')

  // The message is long gone when the other workout ends.
  act(clearToasts)
  act(() => navigate(`/academia/treino/${second.id}`))
  await user.click(await screen.findByRole('button', { name: 'Concluir treino' }))
  await screen.findByText(/^Treino concluído/)
  await user.click(screen.getByRole('button', { name: 'Desfazer: Treino descartado antes' }))
  await waitFor(() => expect(window.location.hash).toBe(`#/academia/treino/${first.id}`))
  const sessions = await listSessions()
  expect(sessions.find((s) => s.id === first.id)).toMatchObject({ finishedAt: null, exercises: [{ sets: [{ done: true }, { done: false }] }] })
  expect(sessions.find((s) => s.id === second.id)!.finishedAt).not.toBeNull()
})

it('shows the saved load when a removed set comes back in the middle', async () => {
  await savePlan(plan)
  const { session } = (await startWorkout('A'))!
  await updateSet(session.id, 'e', 0, { load: 40 })
  await updateSet(session.id, 'e', 1, { load: 50 })
  const user = open(`/academia/treino/${session.id}`)
  await user.click(await screen.findByRole('button', { name: 'Remover última série de Supino' }))
  await screen.findByText('Série removida')
  await user.click(screen.getByRole('button', { name: 'Adicionar série de Supino' }))
  await waitFor(async () => expect((await listSessions())[0]!.exercises[0]!.sets).toHaveLength(2))
  await user.click(screen.getByRole('button', { name: /^Desfazer/ }))
  await waitFor(() => expect(screen.getAllByLabelText(/^Carga/).map((e) => (e as HTMLInputElement).value)).toEqual(['40', '50', '40']))
})

it('goes back to the saved load when a change could not be saved', async () => {
  await savePlan(plan)
  const { session } = (await startWorkout('A'))!
  const user = open(`/academia/treino/${session.id}`)
  const load = await screen.findByLabelText('Carga em kg, série 1 de Supino')
  const full = () => Promise.reject(new DOMException('', 'QuotaExceededError'))
  const read = db.workoutSessions.where.bind(db.workoutSessions)
  const where = vi
    .spyOn(db.workoutSessions, 'where')
    .mockImplementation(((index: string) => (index === 'id' ? { equals: () => ({ modify: full }) } : read(index))) as never)
  await user.clear(load)
  await user.type(load, '55')
  await user.tab()
  await waitFor(() => expect(load).toHaveValue('40'))
  expect(screen.getByText(/Não foi possível salvar/)).toBeInTheDocument()
  where.mockRestore()
})

it('takes a new load on to the next sets once the set is done', async () => {
  await savePlan({ ...plan, exercises: [{ ...plan.exercises[0]!, sets: '4' }] })
  const { session } = (await startWorkout('A'))!
  // The last set is heavier on purpose.
  await updateSet(session.id, 'e', 3, { load: 60 })
  const user = open(`/academia/treino/${session.id}`)
  const loads = () => screen.getAllByLabelText(/^Carga/).map((e) => (e as HTMLInputElement).value)
  await user.type(await screen.findByLabelText('Carga em kg, série 1 de Supino'), '42,5')
  expect(loads()).toEqual(['42,5', '40', '40', '60'])
  await user.click(screen.getByRole('button', { name: 'Feita, série 1 de Supino' }))
  await waitFor(() => expect(loads()).toEqual(['42,5', '42,5', '42,5', '60']))
  // Corrected after it was done: the wrong load does not stay behind.
  await user.type(screen.getByLabelText('Carga em kg, série 1 de Supino'), '45')
  await user.tab()
  await waitFor(() => expect(loads()).toEqual(['45', '45', '45', '60']))
})

it('still takes the load on after leaving the workout, and forgets the place once finished', async () => {
  await savePlan(plan)
  const { session } = (await startWorkout('A'))!
  const path = `/academia/treino/${session.id}`
  const user = open(path)
  await user.type(await screen.findByLabelText('Carga em kg, série 1 de Supino'), '42,5')
  act(() => navigate('/academia'))
  await user.click(await screen.findByRole('link', { name: /Continuar/ }))
  await user.click(await screen.findByRole('button', { name: 'Feita, série 1 de Supino' }))
  await waitFor(async () => expect((await listSessions())[0]!.exercises[0]!.sets.map((s) => s.load)).toEqual([42.5, 42.5]))
  expect(isPlaceKept(path)).toBe(true)
  await user.click(screen.getByRole('button', { name: 'Concluir treino' }))
  await waitFor(() => expect(window.location.hash).toBe('#/academia'))
  expect(isPlaceKept(path)).toBe(false)
})
