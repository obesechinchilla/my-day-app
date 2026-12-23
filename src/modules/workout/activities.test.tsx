import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it } from 'vitest'
import { computeProgress, listEvents } from '@/shared/gamification'
import { addDays, today } from '@/shared/lib/dates'
import { ToastHost } from '@/shared/ui'
import { addActivity, deleteActivity, describeActivity, latestActivity, listActivities, parseKm, parseMinutes, updateActivity, weekText } from './activities'
import { finishWorkout, savePlan, startWorkout, updateSet } from './data'
import { Screen } from './Screen'
import { TodaySummary } from './TodaySummary'

const DAY = today()
const fields = { day: DAY, minutes: null, km: null, notes: '' }
const button = (name: string | RegExp) => screen.findByRole('button', { name })

it('describes what is known', () => {
  const said = (km: number | null, minutes: number | null) => describeActivity({ km, minutes })
  expect([said(5, 30), said(5.2, null), said(null, 90), said(null, 60), said(null, null)]).toEqual([
    '5 km em 30 min, 6:00 min/km',
    '5,2 km',
    '1 h 30 min',
    '1 h',
    '',
  ])
  expect(said(3, 17)).toBe('3 km em 17 min, 5:40 min/km')
})

it('reads amounts, and tells empty from wrong', () => {
  expect(['', '45', '0', '1441', 'x'].map(parseMinutes)).toEqual([null, 45, undefined, undefined, undefined])
  expect(['', '5,25', '0', '1001'].map(parseKm)).toEqual([null, 5.25, undefined, undefined])
})

it('gives the XP of a workout once a day, and takes it back when deleted', async () => {
  const run = await addActivity('run', { ...fields, km: 5 })
  const fight = await addActivity('jiujitsu', { ...fields, km: 3, notes: ' guarda ' })
  expect(fight).toMatchObject({ km: null, notes: 'guarda' })
  const progress = async () => computeProgress(await listEvents(), DAY)
  expect(await progress()).toMatchObject({ totalXp: 40, actionCount: { 'workout.log': 2 } })
  const before = [await listActivities(), await listEvents()]
  const undo = await deleteActivity(run.id)
  expect(await deleteActivity(run.id)).toBeNull()
  expect(await progress()).toMatchObject({ totalXp: 40, actionCount: { 'workout.log': 1 } })
  await undo!()
  expect([await listActivities(), await listEvents()]).toEqual(before)
})

it('refuses days to come and finds the latest by its day', async () => {
  await expect(addActivity('run', { ...fields, day: addDays(DAY, 1) })).rejects.toThrow()
  const run = await addActivity('run', fields)
  await addActivity('jiujitsu', { ...fields, day: addDays(DAY, -2) })
  expect(await latestActivity()).toEqual(run)
  await updateActivity(run, { ...fields, day: addDays(DAY, -3) })
  expect(await latestActivity()).toMatchObject({ kind: 'jiujitsu' })
})

it('registers a run, edits it, and undoes a deletion, next to the workouts of a plan', async () => {
  await savePlan({ id: 'A', name: 'Treino A', exercises: [{ id: 'e', name: 'Supino', sets: '1', reps: '10', load: '40' }] })
  const { session } = (await startWorkout('A'))!
  await updateSet(session.id, 'e', 0, { done: true })
  await finishWorkout(session.id)
  const user = userEvent.setup()
  render(<><Screen path={[]} /><ToastHost /></>)
  await user.click(await button('Corrida'))
  expect(screen.getByLabelText('Distância (km)')).toHaveFocus()
  await user.keyboard('0')
  await user.click(await button('Salvar'))
  expect(screen.getByLabelText('Distância (km)')).toBeInvalid()
  await user.clear(screen.getByLabelText('Distância (km)'))
  await user.type(screen.getByLabelText('Distância (km)'), '5')
  await user.type(screen.getByLabelText('Duração (min)'), '30{Enter}')
  expect(await screen.findByText('Corrida registrada')).toBeVisible()
  const history = within(screen.getByRole('region', { name: 'Treinos recentes' }))
  expect(history.getAllByRole('listitem').map((li) => li.textContent)).toEqual([
    expect.stringContaining('5 km em 30 min, 6:00 min/km'),
    expect.stringContaining('Treino A'),
  ])

  await user.click(history.getByRole('button', { name: /^Corrida/ }))
  await user.type(screen.getByLabelText('Anotação'), 'chuva')
  await user.click(await button('Salvar'))
  expect(await history.findByText('chuva')).toBeVisible()
  await user.click(history.getByRole('button', { name: /^Corrida/ }))
  await user.click(await button('Excluir'))
  await waitFor(() => expect(history.getAllByRole('listitem')).toHaveLength(1))
  await user.click(screen.getAllByRole('button', { name: /^Desfazer/ }).at(-1)!)
  await waitFor(() => expect(history.getAllByRole('listitem')).toHaveLength(2))
})

it('sums up the week, from Monday, and says nothing before the first workout', () => {
  const run = (day: string, km: number | null) => ({ id: day, kind: 'run' as const, day, km, minutes: null, notes: '', createdAt: '' })
  // 2026-12-23 is a Wednesday.
  const said = (sessions: string[], runs: ReturnType<typeof run>[]) => weekText(sessions.map((day) => ({ day })), runs, '2026-12-23')
  expect(said(['2026-12-20'], [run('2026-12-20', 9)])).toBe('')
  expect(said(['2026-12-21'], [])).toBe('1 treino nesta semana')
  expect(said(['2026-12-21', '2026-12-20'], [run('2026-12-22', 5.1), run('2026-12-23', 3.2)])).toBe('3 treinos nesta semana, 8,3 km de corrida')
})

it('repeats the last time of the same kind in one tap', async () => {
  await addActivity('jiujitsu', { ...fields, day: addDays(DAY, -2), minutes: 90 })
  await addActivity('jiujitsu', fields)
  await addActivity('run', { ...fields, km: 5 })
  const user = userEvent.setup()
  render(<Screen path={[]} />)
  await user.click(await button('Jiu-jitsu'))
  await user.click(await button('Igual ao último: 1 h 30 min'))
  expect(screen.getByLabelText('Duração (min)')).toHaveValue('90')
  expect(screen.queryByRole('button', { name: /^Igual/ })).toBeNull()
})

it('registers jiu-jitsu with nothing filled in, and shows it on Hoje', async () => {
  const user = userEvent.setup()
  const home = render(<Screen path={[]} />)
  await user.click(await button('Jiu-jitsu'))
  expect(screen.queryByLabelText('Distância (km)')).toBeNull()
  await user.click(await button('Salvar'))
  await waitFor(async () => expect(await listActivities()).toMatchObject([{ kind: 'jiujitsu', day: DAY, minutes: null }]))
  home.unmount()
  render(<TodaySummary />)
  expect(await screen.findByText('Jiu-jitsu')).toBeVisible()
  expect(screen.getByText('Feito hoje')).toBeVisible()
})
