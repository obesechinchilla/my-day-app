import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it } from 'vitest'
import { matchRoute, usePath } from '@/shared/lib/router'
import { ToastHost } from '@/shared/ui'
import { exerciseHistory, finishWorkout, getPlan, getSession, previousSets, savePlan, startWorkout, updateSet } from './data'
import { suggestExercises } from './exercises'
import { Screen } from './Screen'
import { addExercise, removeExercise, swapExercise } from './sessionExercises'

const exercise = (id: string, name: string, load = '40', rest = '') => ({ id, name, sets: '3', reps: '10', load, rest })

/** Treino A, with a bench press and a row, after a Treino B that had a dumbbell press. */
async function start() {
  await savePlan({ id: 'B', name: 'Treino B', exercises: [exercise('h', 'Supino reto com halteres', '18')] })
  const b = (await startWorkout('B'))!.session
  await updateSet(b.id, 'h', 0, { done: true, reps: 8 })
  await finishWorkout(b.id)
  await savePlan({ id: 'A', name: 'Treino A', exercises: [exercise('s', 'Supino reto com barra', '60', '120'), exercise('r', 'Remada baixa')] })
  return (await startWorkout('A'))!.session.id
}
const shown = async (id: string) => (await getSession(id))!.exercises.map((e) => `${e.name}: ${e.sets.map((s) => (s.done ? 'x' : '-')).join('')}`)
const changed = (result: Awaited<ReturnType<typeof swapExercise>>) => {
  if (result === null || result === 'taken') throw new Error(`Not changed: ${result}`)
  return result
}

it('swaps an untouched exercise in its place, with its last values, and undoes it', async () => {
  const id = await start()
  const before = await getSession(id)
  const { undo } = changed(await swapExercise(id, 's', 'Supino reto com halteres'))
  const after = (await getSession(id))!
  expect(await shown(id)).toEqual(['Supino reto com halteres: ---', 'Remada baixa: ---'])
  expect(after.exercises[0]).toMatchObject({ restSeconds: 120, sets: [{ reps: 8, load: 18, rir: null }, { load: 18 }, { load: 18 }] })
  // Only today is different.
  expect((await getPlan('A'))!.exercises.map((e) => e.name)).toEqual(['Supino reto com barra', 'Remada baixa'])
  expect(await undo()).toBe(true)
  expect(await getSession(id)).toEqual(before)
})

it('keeps the done sets where they were done', async () => {
  const id = await start()
  await updateSet(id, 's', 0, { done: true })
  const { undo } = changed(await swapExercise(id, 's', 'Flexão de braços'))
  expect(await shown(id)).toEqual(['Supino reto com barra: x', 'Flexão de braços: --', 'Remada baixa: ---'])
  expect(await undo()).toBe(true)
  expect(await shown(id)).toEqual(['Supino reto com barra: x--', 'Remada baixa: ---'])
})

it('never loses a set marked before the undo', async () => {
  const id = await start()
  const swap = changed(await swapExercise(id, 's', 'Flexão de braços'))
  const added = (await getSession(id))!.exercises[0]!
  await updateSet(id, added.exerciseId, 0, { done: true })
  expect(await swap.undo()).toBe(false)
  expect(await shown(id)).toEqual(['Supino reto com barra: ---', 'Flexão de braços: x--', 'Remada baixa: ---'])
  const extra = changed(await addExercise(id, 'Prancha'))
  await updateSet(id, (await getSession(id))!.exercises.at(-1)!.exerciseId, 0, { done: true })
  expect(await extra.undo()).toBe(false)
  expect(await shown(id)).toHaveLength(4)
})

it('refuses an exercise that is already there, and keeps the last one', async () => {
  const id = await start()
  expect(await addExercise(id, ' remada BAIXA ')).toBe('taken')
  expect(await swapExercise(id, 's', 'Remada baixa')).toBe('taken')
  expect(await swapExercise(id, 'gone', 'Prancha')).toBeNull()
  expect(await addExercise('gone', 'Prancha')).toBeNull()
  const undo = await removeExercise(id, 's')
  expect(await shown(id)).toEqual(['Remada baixa: ---'])
  expect(await removeExercise(id, 'r')).toBeNull()
  await undo!()
  await undo!()
  expect(await shown(id)).toEqual(['Supino reto com barra: ---', 'Remada baixa: ---'])
})

it('counts for the history of that exercise in every plan', async () => {
  const id = await start()
  changed(await swapExercise(id, 's', 'Supino reto com halteres'))
  await updateSet(id, (await getSession(id))!.exercises[0]!.exerciseId, 0, { done: true, load: 20 })
  await finishWorkout(id)
  expect((await exerciseHistory('h')).entries.map((e) => e.planName)).toEqual(['Treino A', 'Treino B'])
  expect((await previousSets([{ id: 'h', name: 'Supino reto com halteres' }])).get('h')).toMatchObject([{ load: 20 }])
})

it('suggests other ways of the same movement, the own ones first', () => {
  const own = ['Rosca direta', 'Supino com pausa', 'Supino reto com barra']
  const found = suggestExercises(own, 'Supino reto com barra')
  expect(found.slice(0, 2)).toEqual(['Supino com pausa', 'Supino reto com halteres'])
  expect(found.every((name) => name.startsWith('Supino'))).toBe(true)
  expect(found).not.toContain('Supino reto com barra')
  // The other chairs work other muscles.
  expect(suggestExercises(own, 'Cadeira extensora')).toEqual(own)
  expect(suggestExercises(own)).toEqual(own)
})

function Page() {
  return (
    <>
      <Screen path={matchRoute(usePath(), '/academia') ?? []} />
      <ToastHost />
    </>
  )
}

it('swaps with two taps, adds by name and takes out, always with undo', async () => {
  const id = await start()
  window.location.hash = `/academia/treino/${id}`
  render(<Page />)
  const user = userEvent.setup()
  await user.click(await screen.findByRole('button', { name: 'Trocar ou tirar Supino reto com barra' }))
  await user.click(within(await screen.findByRole('list', { name: 'Sugestões' })).getByRole('button', { name: 'Supino reto com halteres' }))
  expect(await screen.findByLabelText('Carga em kg, série 1 de Supino reto com halteres')).toHaveValue('18')
  expect(screen.getByText('Trocado por Supino reto com halteres')).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Desfazer' }))
  expect(await screen.findByLabelText('Carga em kg, série 1 de Supino reto com barra')).toHaveValue('60')

  await user.click(screen.getByRole('button', { name: 'Adicionar exercício' }))
  expect(screen.queryByRole('button', { name: 'Adicionar' })).toBeNull()
  await user.type(await screen.findByLabelText('Exercício'), '{Enter}')
  expect(screen.getByText('Dê um nome ao exercício.')).toBeInTheDocument()
  await user.type(screen.getByLabelText('Exercício'), 'remada baixa{Enter}')
  expect(await screen.findByText('Este exercício já está no treino.')).toBeInTheDocument()
  await user.clear(screen.getByLabelText('Exercício'))
  await user.type(screen.getByLabelText('Exercício'), 'prancha{Enter}')
  // Written as in the list.
  expect(await screen.findByRole('heading', { name: 'Prancha' })).toBeInTheDocument()

  await user.click(screen.getByRole('button', { name: 'Trocar ou tirar Prancha' }))
  await user.click(await screen.findByRole('button', { name: 'Tirar do treino' }))
  await waitFor(() => expect(screen.queryByRole('heading', { name: 'Prancha' })).toBeNull())
  await user.click(screen.getByRole('button', { name: 'Desfazer' }))
  expect(await screen.findByRole('heading', { name: 'Prancha' })).toBeInTheDocument()
})

it('does not change a finished workout', async () => {
  const id = await start()
  await updateSet(id, 's', 0, { done: true })
  await finishWorkout(id)
  window.location.hash = `/academia/treino/${id}`
  render(<Page />)
  await screen.findByRole('heading', { name: 'Remada baixa' })
  expect(screen.queryByRole('button', { name: /^Trocar/ })).toBeNull()
  expect(screen.queryByRole('button', { name: 'Adicionar exercício' })).toBeNull()
})

it('puts the sets back in their order when they were done out of order', async () => {
  const id = await start()
  for (const [i, load] of [10, 20, 30].entries()) await updateSet(id, 's', i, { load })
  await updateSet(id, 's', 1, { done: true })
  const { undo } = changed(await swapExercise(id, 's', 'Flexão de braços'))
  expect(await undo()).toBe(true)
  expect((await getSession(id))!.exercises[0]!.sets.map((s) => s.load)).toEqual([10, 20, 30])
})

it('never leaves the same exercise twice after an undo, nor loses a done set', async () => {
  const id = await start()
  const swap = changed(await swapExercise(id, 'r', 'Levantamento terra'))
  changed(await addExercise(id, 'Remada baixa'))
  expect(await swap.undo()).toBe(true)
  expect(await shown(id)).toEqual(['Supino reto com barra: ---', 'Remada baixa: ---'])

  await updateSet(id, 'r', 0, { done: true })
  const undo = await removeExercise(id, 'r')
  changed(await addExercise(id, 'Remada baixa'))
  await updateSet(id, (await getSession(id))!.exercises.at(-1)!.exerciseId, 0, { done: true })
  await undo!()
  expect(await shown(id)).toEqual(['Supino reto com barra: ---', 'Remada baixa: xx--'])
})

it('adds one never trained with the values of the plan that has it', async () => {
  const id = await start()
  await savePlan({ id: 'C', name: 'Treino C', exercises: [{ id: 'p', name: 'Puxada frontal', sets: '4', reps: '12', load: '55', rest: '180' }] })
  changed(await addExercise(id, 'puxada frontal'))
  const added = (await getSession(id))!.exercises.at(-1)!
  expect(added.restSeconds).toBe(180)
  expect(added.sets).toEqual(Array.from({ length: 4 }, () => ({ reps: 12, load: 55, rir: null, done: false })))
})
