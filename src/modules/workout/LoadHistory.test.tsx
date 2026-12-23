import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it } from 'vitest'
import { db, type SessionSet, type WorkoutSession } from '@/shared/db'
import { matchRoute, usePath } from '@/shared/lib/router'
import { exerciseHistory, listTrainedExercises, savePlan, startWorkout } from './data'
import { Screen } from './Screen'

const set = (reps: number, load: number | null, done = true): SessionSet => ({ reps, load, rir: null, done })

const addPast = (day: string, exerciseId: string, name: string, sets: SessionSet[], over: Partial<WorkoutSession> = {}) =>
  db.workoutSessions.add({
    id: day,
    planId: 'A',
    planName: 'Treino A',
    day,
    startedAt: `${day}T10:00:00.000Z`,
    finishedAt: `${day}T11:00:00.000Z`,
    exercises: [{ exerciseId, name, restSeconds: null, sets }],
    ...over,
  })

function TestApp() {
  const path = usePath()
  return <Screen key={path} path={matchRoute(path, '/academia') ?? []} />
}

it('joins the same exercise by id or name, newest first, with done sets of finished workouts', async () => {
  await addPast('2025-01-01', 'a', 'Supino', [set(10, 42.5), set(9, 50, false)])
  await addPast('2025-01-02', 'b', 'SUPÍNO reto ', [set(8, 40)], { planName: 'Treino B' })
  await addPast('2025-01-03', 'a', 'Supino reto', [set(6, 42.5)])
  await addPast('2025-01-04', 'c', 'Remada', [set(12, null)])
  await addPast('2025-01-05', 'a', 'Supino reto', [set(5, 99, false)])
  await addPast('2025-01-06', 'a', 'Supino reto', [set(5, 99)], { finishedAt: null })

  const history = await exerciseHistory('b')
  expect(history.entries.map((e) => e.day)).toEqual(['2025-01-03', '2025-01-02', '2025-01-01'])
  expect(history.entries[2]!.sets).toEqual([set(10, 42.5)])
  expect(history.best).toEqual({ load: 42.5, day: '2025-01-01' })
  expect((await exerciseHistory('a')).entries).toEqual(history.entries)
  expect((await exerciseHistory('a')).name).toBe('Supino reto')

  expect((await exerciseHistory('c')).best).toBeNull()
  expect(await exerciseHistory('unknown')).toEqual({ name: null, entries: [], best: null })
  expect((await listTrainedExercises()).map((e) => [e.name, e.lastSets])).toEqual([
    ['Remada', [set(12, null)]],
    ['Supino reto', [set(6, 42.5)]],
  ])
})

it('opens from the workout home, shows the summary and loads more', async () => {
  for (let i = 1; i <= 22; i++) await addPast(`2025-03-${String(i).padStart(2, '0')}`, 'a', 'Supino', [set(i, i === 3 ? 42.5 : 40)])
  window.location.hash = '/academia'
  render(<TestApp />)
  const user = userEvent.setup()
  await user.click(await screen.findByRole('link', { name: 'Evolução das cargas' }))
  await user.click(await screen.findByRole('link', { name: /Supino/ }))
  expect(await screen.findByText(/Maior carga: 42,5 kg, em 3 de mar/)).toBeInTheDocument()
  expect(screen.getAllByRole('listitem')).toHaveLength(20)
  expect(screen.queryByText(/Treino A/)).toBeNull()
  await user.click(screen.getByRole('button', { name: 'Ver mais' }))
  expect(screen.getAllByRole('listitem')).toHaveLength(22)
  expect(screen.getByRole('link', { name: 'Voltar' })).toHaveAttribute('href', '#/academia/historico')
})

it('opens from a workout and returns to it', async () => {
  await savePlan({ id: 'A', name: 'Treino A', exercises: [{ id: 'a', name: 'Supino', sets: '2', reps: '10', load: '40' }] })
  const { session } = (await startWorkout('A'))!
  window.location.hash = `/academia/treino/${session.id}`
  render(<TestApp />)
  const user = userEvent.setup()
  await user.click(await screen.findByRole('link', { name: 'Ver histórico de Supino' }))
  expect(await screen.findByText('Nenhum registro ainda')).toBeInTheDocument()
  await user.click(screen.getByRole('link', { name: 'Voltar' }))
  expect(await screen.findByRole('button', { name: 'Concluir treino' })).toBeInTheDocument()
})
