import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it } from 'vitest'
import { addDays, today } from '@/shared/lib/dates'
import { addMeal } from './data'
import { dayHistory } from './history'
import { Screen } from './Screen'
import { addWater } from './water'

const DAY = '2026-01-02'
const eat = (day: string, kcal: number) => addMeal(day, { name: 'X', kcal, time: '12:00' })

it('sums each registered day, newest first, across the year', async () => {
  await eat(DAY, 500)
  await eat('2025-12-31', 1000)
  await eat('2025-12-31', 800)
  await eat('2025-12-30', 2200)
  await addWater('2025-12-29', 300)
  await eat('2025-11-01', 9000)
  expect(await dayHistory(DAY, 30)).toEqual({
    days: [
      { day: DAY, kcal: 500, waterMl: 0 },
      { day: '2025-12-31', kcal: 1800, waterMl: 0 },
      { day: '2025-12-30', kcal: 2200, waterMl: 0 },
      { day: '2025-12-29', kcal: null, waterMl: 300 },
    ],
    // Today is not over, and days without meals are not zero.
    averageKcal: 2000,
    hasMore: true,
  })
  expect(await dayHistory(DAY, 90)).toMatchObject({ averageKcal: 4333, hasMore: false })
})

it('has no average for a single day', async () => {
  await eat('2025-12-31', 1000)
  expect(await dayHistory(DAY, 30)).toMatchObject({ averageKcal: null })
})

it('opens a day and older days', async () => {
  const [yesterday, old] = [addDays(today(), -1), addDays(today(), -40)]
  await eat(yesterday, 1500)
  await eat(old, 900)
  render(<Screen path={['historico']} />)
  expect(await screen.findByRole('link', { name: /Ontem.*1\.500 kcal/ })).toHaveAttribute('href', `#/calorias/${yesterday}`)
  await userEvent.click(screen.getByRole('button', { name: 'Ver mais' }))
  expect(await screen.findByRole('link', { name: /900 kcal/ })).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Ver mais' })).not.toBeInTheDocument()
})
