const kept = new Set<string>()

/** Asks that a screen always reopen where it was left, not only when going back, e.g. a workout under way. */
export function keepPlace(path: string, keep: boolean): void {
  if (keep) kept.add(path)
  else kept.delete(path)
}

export const isPlaceKept = (path: string) => kept.has(path)
