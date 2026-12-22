import { afterEach, expect, it, vi } from 'vitest'
import { keepUpdated } from './updates'

function container(controller: object | null) {
  const update = vi.fn(async () => {})
  return Object.assign(new EventTarget(), { controller, update, getRegistration: async () => ({ update }) })
}
const show = (state: 'visible' | 'hidden') => {
  vi.spyOn(document, 'visibilityState', 'get').mockReturnValue(state)
  document.dispatchEvent(new Event('visibilitychange'))
}
const start = (c: ReturnType<typeof container>) => {
  const reload = vi.fn()
  keepUpdated(c as unknown as ServiceWorkerContainer, reload)
  return reload
}
afterEach(() => {
  vi.useRealTimers()
  document.body.innerHTML = ''
})

it('changes to the new version only out of sight, with nothing being typed', () => {
  const c = container({})
  const reload = start(c)
  show('hidden')
  expect(reload).not.toHaveBeenCalled()
  show('visible')
  c.dispatchEvent(new Event('controllerchange'))
  expect(reload).not.toHaveBeenCalled()
  document.body.innerHTML = '<input />'
  document.querySelector('input')!.focus()
  show('hidden')
  expect(reload).not.toHaveBeenCalled()
  document.body.innerHTML = '<button data-keep-page>Desfazer</button>'
  show('hidden')
  expect(reload).not.toHaveBeenCalled()
  document.body.innerHTML = ''
  show('hidden')
  expect(reload).toHaveBeenCalledOnce()
})

it('does not reload on the first visit', () => {
  const c = container(null)
  const reload = start(c)
  c.dispatchEvent(new Event('controllerchange'))
  show('hidden')
  expect(reload).not.toHaveBeenCalled()
})

it('looks for a new version when it comes back, at most once an hour', async () => {
  vi.useFakeTimers()
  const c = container({})
  start(c)
  show('visible')
  vi.advanceTimersByTime(61 * 60 * 1000)
  show('visible')
  show('visible')
  await vi.runAllTimersAsync()
  expect(c.update).toHaveBeenCalledOnce()
})
