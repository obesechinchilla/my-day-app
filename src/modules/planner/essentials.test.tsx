import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { db } from '@/shared/db'
import { computeProgress, listEvents } from '@/shared/gamification'
import { addDays, dayToDate, today } from '@/shared/lib/dates'
import { ToastHost } from '@/shared/ui'
import { EssentialsScreen } from './EssentialsScreen'
import { EssentialsSummary } from './EssentialsSummary'
import { addEssential, endEssential, listEssentials, renameEssential, setEssentialDone } from './essentials'

const DAY = today()
// The card is another one after midnight, whatever the hour the tests run at.
beforeEach(() => void vi.useFakeTimers({ now: dayToDate(DAY), toFake: ['Date'] }))
afterEach(() => vi.useRealTimers())
const xp = async () => computeProgress(await listEvents(), DAY).totalXp
const first = async () => (await listEssentials(DAY))[0]!
const button = (name: string | RegExp) => screen.findByRole('button', { name })

it('counts each day once, gives XP and takes it back', async () => {
  expect(await addEssential('  Vitamina ')).toBe(true)
  expect(await addEssential('vitamina')).toBe(false)
  await expect(async () => addEssential(' ')).rejects.toThrow()
  const { essential } = await first()
  expect(essential.name).toBe('Vitamina')
  await Promise.all([setEssentialDone(essential.id, DAY, true), setEssentialDone(essential.id, DAY, true)])
  expect(await db.essentialChecks.count()).toBe(1)
  expect(await xp()).toBe(5)
  await setEssentialDone(essential.id, DAY, false)
  expect([await xp(), (await first()).days.size]).toEqual([0, 0])
})

it('starts each day clean and shows only the last seven', async () => {
  await addEssential('Vitamina')
  const { essential } = await first()
  for (const ago of [0, 1, 6, 7]) await setEssentialDone(essential.id, addDays(DAY, -ago), true)
  expect([...(await first()).days].sort()).toEqual([addDays(DAY, -6), addDays(DAY, -1), DAY])
  expect((await listEssentials(addDays(DAY, 1)))[0]!.days.has(addDays(DAY, 1))).toBe(false)
  expect(() => setEssentialDone(essential.id, addDays(DAY, 1), true)).toThrow()
})

it('keeps what was done when a habit leaves the list, with undo', async () => {
  await addEssential('Vitamina')
  const { essential } = await first()
  await setEssentialDone(essential.id, DAY, true)
  const undo = await endEssential(essential.id)
  expect(await endEssential(essential.id)).toBeNull()
  expect([await listEssentials(DAY), await xp()]).toEqual([[], 5])
  await undo!()
  expect((await first()).days.has(DAY)).toBe(true)
  await addEssential('Ler')
  expect(await renameEssential(essential.id, 'LER')).toBe(false)
  expect(await renameEssential(essential.id, 'Vitamina D')).toBe(true)
})

it('adds and marks from "Hoje", in any place of the line', async () => {
  const user = userEvent.setup()
  render(<><EssentialsSummary /><ToastHost /></>)
  await user.click(await button('Adicionar hábito essencial'))
  expect(screen.getByLabelText('Hábito')).toHaveFocus()
  await user.keyboard('{Enter}')
  expect(await screen.findByText('Escreva o nome do hábito.')).toBeVisible()
  await user.keyboard('Vitamina{Enter}')
  await user.click(await screen.findByText('Vitamina'))
  expect(await screen.findByText('Tudo feito por hoje!')).toBeVisible()
  const check = screen.getByRole('checkbox', { name: 'Vitamina' })
  expect(check).toBeChecked()
  await user.click(check)
  expect(await screen.findByText('0 de 1 hoje')).toBeVisible()
})

it('adds, marks an earlier day and takes out in the tab', async () => {
  const user = userEvent.setup()
  render(<><EssentialsScreen /><ToastHost /></>)
  await user.click(await button('Novo hábito'))
  await user.keyboard('Vitamina{Enter}')
  const days = within(await screen.findByRole('group', { name: 'Dias de Vitamina' })).getAllByRole('button')
  expect(days).toHaveLength(7)
  await user.click(days[5]!)
  await waitFor(() => expect(days[5]).toHaveAttribute('aria-pressed', 'true'))
  expect((await first()).days.has(addDays(DAY, -1))).toBe(true)
  await user.click(await button('Editar Vitamina'))
  await user.click(await button('Tirar da lista'))
  await waitFor(() => expect(screen.queryByRole('group')).toBeNull())
  await user.click(await button('Desfazer'))
  expect(await screen.findByRole('group', { name: 'Dias de Vitamina' })).toBeVisible()
})

it('after midnight, still marks the day that is ending, and today when asked', async () => {
  const at = (day: number, hour: number, minute = 0) => vi.setSystemTime(new Date(2026, 11, day, hour, minute))
  const comeBack = () => act(() => void document.dispatchEvent(new Event('visibilitychange')))
  at(22, 23, 50)
  const user = userEvent.setup()
  await addEssential('Skincare')
  const daysDone = async () => (await db.essentialChecks.toArray()).map((c) => c.day).sort()
  render(<EssentialsSummary />)
  expect(await screen.findByText('0 de 1 hoje')).toBeVisible()
  expect(screen.queryByRole('group', { name: 'Dia dos hábitos' })).toBeNull()

  at(23, 0, 20)
  comeBack()
  expect(await screen.findByText('0 de 1 ontem')).toBeVisible()
  await user.click(screen.getByRole('checkbox', { name: 'Skincare' }))
  expect(await screen.findByText('Tudo feito ontem!')).toBeVisible()
  expect(await daysDone()).toEqual(['2026-12-22'])

  await user.click(screen.getByRole('button', { name: 'Hoje' }))
  expect(screen.getByText('0 de 1 hoje')).toBeVisible()
  await user.click(screen.getByRole('checkbox', { name: 'Skincare' }))
  await waitFor(async () => expect(await daysDone()).toEqual(['2026-12-22', '2026-12-23']))

  // The next night starts again on the day that is ending.
  at(24, 1)
  comeBack()
  expect(await screen.findByRole('button', { name: 'Ontem' })).toHaveAttribute('aria-pressed', 'true')
  at(24, 4)
  comeBack()
  expect(await screen.findByText('0 de 1 hoje')).toBeVisible()
  expect(screen.queryByRole('group', { name: 'Dia dos hábitos' })).toBeNull()
})

it('remembers the day chosen for that night, so a tap never undoes the one before', async () => {
  vi.setSystemTime(new Date(2026, 11, 23, 0, 20))
  const user = userEvent.setup()
  await addEssential('Skincare')
  const page = render(<EssentialsSummary />)
  await user.click(await screen.findByRole('checkbox', { name: 'Skincare' }))
  await user.click(screen.getByRole('button', { name: 'Hoje' }))
  page.unmount()
  render(<EssentialsSummary />)
  await user.click(await screen.findByRole('checkbox', { name: 'Skincare' }))
  await waitFor(async () => expect((await db.essentialChecks.toArray()).map((c) => c.day).sort()).toEqual(['2026-12-22', '2026-12-23']))
})

it('keeps the day of the XP when a wrong tap is corrected at once', async () => {
  await addEssential('Vitamina')
  const { id } = (await first()).essential
  await setEssentialDone(id, DAY, true)
  const later = dayToDate(addDays(DAY, 2)).getTime()
  vi.setSystemTime(later)
  await setEssentialDone(id, DAY, false)
  await setEssentialDone(id, DAY, true)
  expect((await listEvents()).map((e) => e.day)).toEqual([DAY])
  await setEssentialDone(id, DAY, false)
  vi.setSystemTime(later + 6 * 60_000)
  await setEssentialDone(id, DAY, true)
  expect((await listEvents()).map((e) => e.day)).toEqual([addDays(DAY, 2)])
})

it('leaves the limit of the new day free for what was marked late at night', async () => {
  vi.setSystemTime(new Date(2026, 11, 23, 0, 20))
  await addEssential('Skincare')
  const { id } = (await listEssentials('2026-12-23'))[0]!.essential
  await setEssentialDone(id, '2026-12-22', true)
  await setEssentialDone(id, '2026-12-23', true)
  vi.setSystemTime(new Date(2026, 11, 23, 9))
  await setEssentialDone(id, '2026-12-21', true)
  expect((await listEvents()).map((e) => [e.recordId.split('|')[1], e.day]).sort()).toEqual([
    ['2026-12-21', '2026-12-23'],
    ['2026-12-22', '2026-12-22'],
    ['2026-12-23', '2026-12-23'],
  ])
})
