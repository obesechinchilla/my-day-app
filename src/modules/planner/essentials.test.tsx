import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it } from 'vitest'
import { db } from '@/shared/db'
import { computeProgress, listEvents } from '@/shared/gamification'
import { addDays, today } from '@/shared/lib/dates'
import { ToastHost } from '@/shared/ui'
import { EssentialsScreen } from './EssentialsScreen'
import { EssentialsSummary } from './EssentialsSummary'
import { addEssential, endEssential, listEssentials, renameEssential, setEssentialDone } from './essentials'

const DAY = today()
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
