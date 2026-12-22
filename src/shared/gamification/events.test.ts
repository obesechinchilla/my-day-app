import { afterEach, expect, it, vi } from 'vitest'
import { db } from '@/shared/db'
import { listEvents, recordAction, removeRecordEvents, restoreEvents, undoAction } from './events'
import type { XpAction } from './types'

const action: XpAction = { id: 'notes.create', moduleId: 'notes', label: '', xp: 5, dailyLimit: 3 }
afterEach(() => vi.useRealTimers())

it('never scores the same record twice', async () => {
  await Promise.all([recordAction(action, 'a'), recordAction(action, 'a')])
  await recordAction(action, 'a')
  expect(await listEvents()).toHaveLength(1)
})
it('undoes an action and allows it again', async () => {
  await recordAction(action, 'a')
  expect(await undoAction(action, 'a')).toHaveLength(1)
  expect(await undoAction(action, 'a')).toHaveLength(0)
  await recordAction(action, 'a')
  expect(await listEvents()).toHaveLength(1)
})
it('restores removed events with their original day', async () => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 20, 23, 50) })
  await recordAction(action, 'a')
  vi.setSystemTime(new Date(2026, 11, 22, 9))
  const removed = await removeRecordEvents('a')
  expect(await listEvents()).toEqual([])
  await restoreEvents(removed)
  expect((await listEvents())[0]!.day).toBe('2026-12-20')
})
it('is rolled back with the transaction that saves the record', async () => {
  await db
    .transaction('rw', db.notes, db.xpEvents, async () => {
      await recordAction(action, 'a')
      throw new Error('save failed')
    })
    .catch(() => {})
  expect(await listEvents()).toEqual([])
})
