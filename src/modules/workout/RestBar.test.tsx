import { act, cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, it, vi } from 'vitest'
import { playChime, prepareSound } from '@/shared/lib/sound'
import { finishWorkout, getRestSettings, savePlan, setRestSetting, startWorkout, updateSet } from './data'
import * as away from './restAway'
import { Screen } from './Screen'

vi.mock('@/shared/lib/sound', () => ({ playChime: vi.fn(), prepareSound: vi.fn() }))

let id: string
beforeEach(async () => {
  vi.mocked(playChime).mockClear()
  vi.mocked(prepareSound).mockClear()
  await savePlan({ id: 'A', name: 'Treino A', exercises: [{ id: 'e', name: 'Supino', sets: '3', reps: '10', load: '40' }] })
  id = (await startWorkout('A'))!.session.id
})

const timer = () => screen.getByRole('timer')
const mark = (n: number) => screen.getByRole('button', { name: `Feita, série ${n} de Supino` })
const skip = () => screen.queryByRole('button', { name: 'Pular descanso' })

async function open() {
  render(<Screen path={['treino', id]} />)
  await waitFor(() => expect(screen.getByRole('button', { name: 'Ajustes do descanso' })).toBeEnabled())
  return userEvent.setup()
}

/** The phone slept and woke up this many seconds later. */
function wakeAfter(seconds: number) {
  const later = Date.now() + seconds * 1000
  vi.spyOn(Date, 'now').mockReturnValue(later)
  act(() => void document.dispatchEvent(new Event('visibilitychange')))
}

it('starts when a set is marked, not when unmarked, and can be skipped', async () => {
  const user = await open()
  expect(timer()).toHaveTextContent('Descanso 1:30')
  await user.click(mark(1))
  expect(skip()).toBeInTheDocument()
  expect(prepareSound).not.toHaveBeenCalled()
  await user.click(skip()!)
  expect(skip()).toBeNull()

  await waitFor(() => expect(mark(1)).toHaveAttribute('aria-pressed', 'true'))
  await user.click(mark(1))
  await waitFor(() => expect(mark(1)).toHaveAttribute('aria-pressed', 'false'))
  expect(skip()).toBeNull()
})

it('restarts with another set, and stops at the last one', async () => {
  const user = await open()
  await user.click(mark(1))
  wakeAfter(60)
  expect(timer()).toHaveTextContent(/0:(30|29)/)
  await waitFor(() => expect(mark(1)).toHaveAttribute('aria-pressed', 'true'))
  await user.click(mark(2))
  expect(timer()).toHaveTextContent('1:30')
  await waitFor(() => expect(mark(2)).toHaveAttribute('aria-pressed', 'true'))
  await user.click(mark(3))
  expect(skip()).toBeNull()
})

it('keeps counting after a reload and says when it ends, with sound if wanted', async () => {
  await setRestSetting('sound', true)
  const user = await open()
  await user.click(mark(1))
  expect(prepareSound).toHaveBeenCalled()
  cleanup()

  await open()
  expect(skip()).toBeInTheDocument()
  expect(screen.getByRole('status')).toBeEmptyDOMElement()
  wakeAfter(91)
  expect(screen.getByRole('status')).toHaveTextContent('Descanso concluído')
  expect(playChime).toHaveBeenCalledTimes(1)
  await user.click(screen.getByRole('button', { name: 'Fechar aviso de descanso' }))
  expect(timer()).toHaveTextContent('1:30')
})

it('stays silent by default and when the end was long ago', async () => {
  let user = await open()
  await user.click(mark(1))
  wakeAfter(91)
  expect(screen.getByRole('status')).toHaveTextContent('Descanso concluído')
  cleanup()
  vi.restoreAllMocks()

  await setRestSetting('sound', true)
  user = await open()
  await user.click(mark(2))
  wakeAfter(120)
  expect(screen.getByRole('status')).toHaveTextContent('Descanso concluído')
  expect(playChime).not.toHaveBeenCalled()
})

it('adjusts the running rest, or the usual duration when idle', async () => {
  const user = await open()
  await user.click(screen.getByRole('button', { name: '+15 s de descanso' }))
  await waitFor(() => expect(timer()).toHaveTextContent('1:45'))
  await user.click(screen.getByRole('button', { name: 'Iniciar descanso' }))
  await user.click(screen.getByRole('button', { name: '-15 s de descanso' }))
  expect(timer()).toHaveTextContent(/1:(30|29)/)
  expect((await getRestSettings()).seconds).toBe(105)
})

it('changes the settings, and does not start by itself when turned off', async () => {
  const user = await open()
  await user.click(screen.getByRole('button', { name: 'Ajustes do descanso' }))
  await user.selectOptions(screen.getByLabelText('Duração'), '2:00')
  await user.click(screen.getByRole('switch', { name: /Começar ao marcar/ }))
  await waitFor(async () => expect(await getRestSettings()).toEqual({ seconds: 120, auto: false, sound: false }))
  await waitFor(() => expect(screen.getByRole('switch', { name: /Começar ao marcar/ })).not.toBeChecked())
  await user.click(screen.getByRole('button', { name: 'Fechar' }))
  await user.click(mark(1))
  await waitFor(() => expect(mark(1)).toHaveAttribute('aria-pressed', 'true'))
  expect(skip()).toBeNull()
  expect(timer()).toHaveTextContent('2:00')
})

it('has no timer in a finished workout', async () => {
  await updateSet(id, 'e', 0, { done: true })
  await finishWorkout(id)
  render(<Screen path={['treino', id]} />)
  await userEvent.click(await screen.findByRole('button', { name: 'Feita, série 2 de Supino' }))
  expect(screen.queryByRole('timer')).toBeNull()
  expect(localStorage.getItem('draft:workout.rest')).toBeNull()
})

it('stops when the set that started it is unmarked, not another one', async () => {
  const user = await open()
  await user.click(mark(1))
  await waitFor(() => expect(mark(1)).toHaveAttribute('aria-pressed', 'true'))
  await user.click(mark(2))
  await waitFor(() => expect(mark(2)).toHaveAttribute('aria-pressed', 'true'))
  await user.click(screen.getByRole('button', { name: '+15 s de descanso' }))
  await user.click(mark(1))
  await waitFor(() => expect(mark(1)).toHaveAttribute('aria-pressed', 'false'))
  expect(skip()).toBeInTheDocument()
  await user.click(mark(2))
  expect(skip()).toBeNull()
})

it('keeps watching the rest after leaving the screen, but not after finishing', async () => {
  const watch = vi.spyOn(away, 'watchRestAway')
  const user = await open()
  await user.click(mark(1))
  cleanup()
  expect(watch).toHaveBeenLastCalledWith(expect.any(Number), false)
  watch.mockClear()
  const again = await open()
  await again.click(screen.getByRole('button', { name: 'Concluir treino' }))
  await waitFor(async () => expect(window.location.hash).toBe('#/academia'))
  cleanup()
  expect(watch).not.toHaveBeenCalled()
})

it('keeps the screen on during the workout, unless turned off', async () => {
  const locks = { held: 0 }
  const request = vi.fn(async () => {
    locks.held++
    return { released: false, release: async () => void locks.held-- }
  })
  Object.defineProperty(navigator, 'wakeLock', { value: { request }, configurable: true })
  try {
    const user = await open()
    await waitFor(() => expect(locks.held).toBe(1))
    await user.click(screen.getByRole('button', { name: 'Ajustes do descanso' }))
    await user.click(await screen.findByRole('switch', { name: /^Tela acesa no treino/ }))
    await waitFor(() => expect(locks.held).toBe(0))
    await user.click(screen.getByRole('switch', { name: /^Tela acesa no treino/ }))
    await waitFor(() => expect(locks.held).toBe(1))
    await updateSet(id, 'e', 0, { done: true })
    await finishWorkout(id)
    await waitFor(() => expect(locks.held).toBe(0))
  } finally {
    Reflect.deleteProperty(navigator, 'wakeLock')
  }
})
