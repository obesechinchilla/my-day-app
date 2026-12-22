import { Dexie } from 'dexie'
import { expect, it, vi } from 'vitest'
import { watchFailedWrites } from './failures'

it('tells only about failures of the database', () => {
  const tell = vi.fn()
  const target = new EventTarget()
  const reject = (reason: unknown) => target.dispatchEvent(Object.assign(new Event('unhandledrejection'), { reason }))
  const stop = watchFailedWrites(tell, target)
  reject(new TypeError('network'))
  expect(tell).not.toHaveBeenCalled()
  reject(new Dexie.QuotaExceededError('full'))
  reject(new DOMException('closed', 'InvalidStateError'))
  expect(tell).toHaveBeenCalledTimes(2)
  stop()
  reject(new Dexie.QuotaExceededError('full'))
  expect(tell).toHaveBeenCalledTimes(2)
})
