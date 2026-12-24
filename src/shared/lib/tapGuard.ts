const last = new Map<string, number>()

/**
 * True when the same action was already tapped a moment ago, so a double tap acts only once.
 * Don't use it where quick repeated taps are normal, such as adding water.
 */
export function isRepeatTap(action: string, now = Date.now()): boolean {
  const before = last.get(action)
  if (before !== undefined && now >= before && now - before < 600) return true
  last.set(action, now)
  return false
}

const NEXT_ROW_MS = 400
let lastRow: { id: string; list: Element | null; at: number } | null = null

/**
 * For lists where a checked row leaves its place and the next one takes it, under the same finger:
 * true when a double tap would check that one too. A list that emptied leaves its place to the one below. The same row can be unchecked right away.
 */
export function isTapOnNextRow(id: string, list: Element | null, at: number): boolean {
  const again = lastRow !== null && id !== lastRow.id && (list === lastRow.list || !lastRow.list?.isConnected) && at - lastRow.at < NEXT_ROW_MS
  // A repeated tap, or a key held down, keeps the guard up.
  lastRow = { id: again && lastRow ? lastRow.id : id, list, at }
  return again
}

/** For tests, which tap faster than people. */
export function forgetTaps(): void {
  last.clear()
  lastRow = null
}

const DEAF_MS = 400
let deafUntil = 0

/**
 * For when a screen or a panel goes away with a tap: the second tap of a double tap would land on
 * whatever is now under the finger. Keys still work: their clicks have no `detail`.
 */
export function ignoreTaps(): void {
  deafUntil = Date.now() + DEAF_MS
}

document.addEventListener(
  'click',
  (event) => {
    if (!event.isTrusted || event.detail === 0 || Date.now() >= deafUntil) return
    event.preventDefault()
    event.stopPropagation()
  },
  { capture: true },
)
