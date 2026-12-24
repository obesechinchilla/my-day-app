import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { computeProgress, listEvents } from '@/shared/gamification'
import { addDays, dayToDate, today } from '@/shared/lib/dates'
import { ToastHost } from '@/shared/ui'
import { addNight, average, averageTime, deleteNight, lastDays, listNights, minutesAsleep, updateNight } from './data'
import { Screen } from './Screen'
import { SleepChart } from './SleepChart'
import { TodayPrompt } from './TodayPrompt'
import { TodaySummary } from './TodaySummary'

const DAY = today()
// A night of today can only be registered after waking up.
beforeEach(() => void vi.useFakeTimers({ toFake: ['Date'], now: dayToDate(DAY).setHours(12) }))
afterEach(() => vi.useRealTimers())
const night = (day = DAY, bedTime = '23:00', wakeTime = '07:00') => ({ day, bedTime, wakeTime })
const button = (name: string | RegExp) => screen.findByRole('button', { name })

it('counts the time asleep, across midnight or not', () => {
  const asleep = (bedTime: string, wakeTime: string) => minutesAsleep({ bedTime, wakeTime })
  expect([asleep('23:10', '06:40'), asleep('00:30', '08:00'), asleep('07:00', '07:00'), asleep('', '07:00'), asleep('00:00', '00:01')]).toEqual([450, 450, null, null, 1])
})

it('keeps one night a day, and gives and takes back its XP', async () => {
  const first = (await addNight(night()))!
  expect(await addNight(night(DAY, '22:00'))).toBeNull()
  const second = (await addNight(night(addDays(DAY, -1))))!
  expect(await updateNight(second.id, night(DAY))).toBe(false)
  expect(await updateNight(second.id, night(addDays(DAY, -2), '01:00'))).toBe(true)
  // Two nights registered today score once.
  const xp = async () => computeProgress(await listEvents(), DAY).totalXp
  expect(await xp()).toBe(10)
  await expect(addNight(night(addDays(DAY, 1)))).rejects.toThrow()
  await expect(addNight(night(addDays(DAY, -5), '07:00'))).rejects.toThrow()

  const before = [await listNights(), await listEvents()]
  const undo = await deleteNight(first.id)
  expect(await deleteNight(first.id)).toBeNull()
  expect(await undo!()).toBe(true)
  expect([await listNights(), await listEvents()]).toEqual(before)
  const again = await deleteNight(first.id)
  await addNight(night(DAY, '21:00'))
  expect(await again!()).toBe(false)
  expect((await listNights()).filter((n) => n.day === DAY)).toMatchObject([{ bedTime: '21:00' }])
})

it('gives a point to each day and averages only the registered ones', async () => {
  await addNight(night(DAY, '23:00', '06:00'))
  await addNight(night(addDays(DAY, -2), '23:00', '08:00'))
  await addNight(night(addDays(DAY, -9)))
  const points = lastDays(await listNights(), 7, DAY)
  expect(points.map((p) => p.minutes)).toEqual([null, null, null, null, 540, null, 420])
  expect(points.at(-1)!.day).toBe(DAY)
  expect(average(points)).toBe(480)
  expect(average([])).toBeNull()
})

it('averages times of the day around midnight', () => {
  expect([averageTime(['23:00', '01:00']), averageTime(['23:30', '23:50', '00:10']), averageTime(['07:00', '08:00'])]).toEqual(['00:00', '23:50', '07:30'])
  // Opposite times have no middle.
  expect([averageTime(['06:00', '18:00']), averageTime([])]).toEqual([null, null])
})

it('draws a dot for each night, joined, and dashed over the missing days', () => {
  const minutes = [480, 450, null, 420, null, null, null]
  const { container } = render(<SleepChart points={minutes.map((m, i) => ({ day: addDays('2026-12-17', i), minutes: m }))} />)
  expect(container.querySelectorAll('circle')).toHaveLength(3)
  const joins = [...container.querySelectorAll('line.stroke-sleep-strong')]
  expect(joins.map((l) => l.hasAttribute('stroke-dasharray'))).toEqual([false, true])
  expect(screen.getByRole('img', { name: /3 noites registradas, média de 7 h 30 min\. Última: 7 h/ })).toBeVisible()
})

it('registers from Hoje, starting from the times of the last night', async () => {
  await addNight(night(addDays(DAY, -1), '22:30', '06:15'))
  const user = userEvent.setup()
  render(<TodaySummary />)
  await user.click(await button('Registrar noite'))
  expect(screen.getByLabelText('Dormi às')).toHaveValue('22:30')
  expect(screen.getByText('7 h 45 min')).toBeVisible()
  await user.click(await button('Salvar'))
  expect(await screen.findByText('Esta noite')).toBeVisible()
  expect((await listNights())[0]).toMatchObject(night(DAY, '22:30', '06:15'))
})

it('asks about the night only in the morning, and only who has been registering', async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  const at = (hour: number) => vi.setSystemTime(new Date(2026, 11, 23, hour))
  const shows = async () => {
    const { unmount } = render(<><TodayPrompt /><p>pronto</p></>)
    await screen.findByText('pronto')
    await new Promise((r) => setTimeout(r, 50))
    const found = screen.queryByRole('button', { name: 'Como foi a noite?' }) !== null
    unmount()
    return found
  }
  at(9)
  expect(await shows()).toBe(false)
  await addNight(night('2026-12-21'))
  expect(await shows()).toBe(true)
  for (const hour of [0, 15]) {
    at(hour)
    expect(await shows()).toBe(false)
  }
  at(9)
  await addNight(night('2026-12-23'))
  expect(await shows()).toBe(false)
  vi.useRealTimers()
})

it('explains a repeated day, edits, and undoes a deletion', async () => {
  const user = userEvent.setup()
  render(<><Screen /><ToastHost /></>)
  expect(await screen.findByText(/começa com a primeira noite/)).toBeVisible()
  for (let i = 0; i < 2; i++) {
    await user.click(await button('Registrar noite'))
    await user.click(await button('Salvar'))
    if (!i) await screen.findByText('Noite registrada')
  }
  expect(await screen.findByText(/^Este dia já tem uma noite/)).toBeVisible()
  await user.click(await button('Fechar'))
  const list = within(await screen.findByRole('region', { name: 'Noites' }))
  await user.click(list.getByRole('button', { name: /^Hoje/ }))
  const wake = screen.getByLabelText('Acordei às')
  await user.clear(wake)
  await user.type(wake, '08:30')
  await user.click(await button('Salvar'))
  expect(await list.findByText('9 h 30 min')).toBeVisible()
  await user.click(list.getByRole('button', { name: /^Hoje/ }))
  await user.click(await button('Excluir'))
  await screen.findByText(/começa com a primeira noite/)
  await user.click(screen.getAllByRole('button', { name: /^Desfazer/ }).at(-1)!)
  await waitFor(async () => expect(await listNights()).toMatchObject([{ wakeTime: '08:30' }]))
})

it('keeps what was typed when midnight passes', async () => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 22, 23, 59) })
  render(<Screen />)
  await userEvent.click(await button('Registrar noite'))
  fireEvent.change(screen.getByLabelText('Dormi às'), { target: { value: '01:15' } })
  vi.setSystemTime(new Date(2026, 11, 23, 0, 1))
  fireEvent.change(screen.getByLabelText('Acordei às'), { target: { value: '09:00' } })
  await userEvent.click(await button('Salvar'))
  await waitFor(async () => expect(await listNights()).toMatchObject([night('2026-12-22', '01:15', '09:00')]))
  vi.useRealTimers()
})

it('does not register a night that did not happen yet', async () => {
  vi.setSystemTime(dayToDate(DAY).setHours(0, 30))
  render(<Screen />)
  await userEvent.click(await button('Registrar noite'))
  await userEvent.click(await button('Salvar'))
  expect(await screen.findByText(/^Hoje ainda não chegou neste horário/)).toBeVisible()
  expect(await listNights()).toEqual([])
  fireEvent.change(screen.getByLabelText('Dia em que acordei'), { target: { value: addDays(DAY, -1) } })
  await userEvent.click(await button('Salvar'))
  await waitFor(async () => expect(await listNights()).toMatchObject([night(addDays(DAY, -1))]))
})
