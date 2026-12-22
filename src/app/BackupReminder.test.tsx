import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it } from 'vitest'
import { db, LAST_BACKUP_KEY, setSetting } from '@/shared/db'
import { addDays, nowIso, today } from '@/shared/lib/dates'
import { BackupReminder } from './BackupReminder'
import { backupDueDay } from './backupDue'

const usedOn = (day: string) => db.xpEvents.add({ id: 'e1', moduleId: 'notes', action: 'notes.create', recordId: 'n1', xp: 5, dailyLimit: 5, day, at: nowIso() })

it('knows when a copy is due', () => {
  expect(backupDueDay(null, null)).toBeNull()
  expect(backupDueDay(null, '2026-12-28')).toBe('2027-01-04')
  expect(backupDueDay('2026-12-22', '2026-01-01')).toBe('2027-01-21')
})

it('appears after a week of use and waits when asked', async () => {
  await usedOn(addDays(today(), -7))
  render(<BackupReminder />)
  expect(await screen.findByText('Guarde uma cópia dos seus dados')).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Lembrar depois' }))
  await waitFor(() => expect(screen.queryByRole('region')).not.toBeInTheDocument())
})

it('goes away once there is a copy and returns a month later', async () => {
  await usedOn(addDays(today(), -90))
  render(<BackupReminder />)
  await screen.findByText('Guarde uma cópia dos seus dados')
  await setSetting(LAST_BACKUP_KEY, nowIso())
  await waitFor(() => expect(screen.queryByRole('region')).not.toBeInTheDocument())
  await setSetting(LAST_BACKUP_KEY, new Date(Date.now() - 31 * 86_400_000).toISOString())
  expect(await screen.findByText('Hora de uma nova cópia')).toBeInTheDocument()
})
