import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it } from 'vitest'
import { listEvents } from '@/shared/gamification'
import { matchRoute, navigate, usePath } from '@/shared/lib/router'
import { ToastHost } from '@/shared/ui'
import { listPlans, listSessions, savePlan, startWorkout } from './data'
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
  expect((await listSessions())[0]!.exercises[0]!.sets[0]).toEqual({ reps: 10, load: 37.5, done: true })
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
