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
