import 'fake-indexeddb/auto'
import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach, beforeEach } from 'vitest'
import { db } from '@/shared/db'
import { forgetTaps } from '@/shared/lib/tapGuard'
import { clearToasts } from '@/shared/ui'

// jsdom has no <dialog> behaviour.
HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
  this.open = true
}
HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
  this.open = false
  this.dispatchEvent(new Event('close'))
}
window.scrollTo = () => {}
Element.prototype.scrollIntoView ??= () => {}

beforeEach(async () => {
  localStorage.clear()
  window.location.hash = ''
  await db.transaction('rw', db.tables, () => Promise.all(db.tables.map((t) => t.clear())))
})
afterEach(() => {
  cleanup()
  clearToasts()
  forgetTaps()
})
