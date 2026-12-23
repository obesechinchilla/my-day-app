/** Long enough for the screen to follow what was saved. */
const SETTLE_MS = 200

/**
 * For when the button just used goes away with what it did: the focus would be lost with it, and who uses
 * a keyboard or a screen reader would start again from the top of the page. It goes to the screen instead.
 */
export function keepFocus(): void {
  setTimeout(() => {
    // Nothing to do when a test is already over.
    if (typeof document === 'undefined' || document.activeElement !== document.body) return
    document.querySelector('main')?.focus({ preventScroll: true })
  }, SETTLE_MS)
}
