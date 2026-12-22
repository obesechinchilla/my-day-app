import { act, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { Sheet } from './Sheet'

/** Stands in for the phone's visible area, which jsdom does not have. */
class FakeView extends EventTarget {
  height = 812
  offsetTop = 0
  scale = 1
  change(values: Partial<Pick<FakeView, 'height' | 'offsetTop' | 'scale'>>) {
    act(() => {
      Object.assign(this, values)
      this.dispatchEvent(new Event('resize'))
    })
  }
}

afterEach(() => vi.unstubAllGlobals())

it('stays above the phone keyboard and comes back when it closes', () => {
  const view = new FakeView()
  vi.stubGlobal('visualViewport', view)
  vi.spyOn(document.documentElement, 'clientHeight', 'get').mockReturnValue(812)
  Element.prototype.scrollIntoView = vi.fn()
  const { unmount } = render(<Sheet title="Nota" onClose={() => {}}><textarea data-autofocus /></Sheet>)
  const { style } = screen.getByRole('dialog')
  expect([style.top, style.height]).toEqual(['0px', '812px'])

  view.change({ height: 476, offsetTop: 120 })
  expect([style.top, style.height]).toEqual(['120px', '476px'])
  expect(Element.prototype.scrollIntoView).toHaveBeenCalled()

  view.change({ height: 300, scale: 1.6 })
  expect(style.height).toBe('476px')

  // The offset left behind by some iOS versions is ignored.
  view.change({ height: 812, offsetTop: 24, scale: 1 })
  expect([style.top, style.height]).toEqual(['0px', '812px'])

  unmount()
  view.change({ height: 100 })
  expect(style.height).toBe('812px')
})

it('works where the visible area is not available', () => {
  vi.stubGlobal('visualViewport', undefined)
  render(<Sheet title="Nota" onClose={() => {}}><textarea data-autofocus /></Sheet>)
  expect(screen.getByRole('textbox')).toHaveFocus()
})
