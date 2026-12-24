const KEY = 'workout.loadsBefore'

/** Kept on the device: the phone may close the app between typing the load and marking the set. */
function read(): Record<string, number | null> {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '{}') as Record<string, number | null>
  } catch {
    return {}
  }
}

function write(loads: Record<string, number | null>) {
  try {
    localStorage.setItem(KEY, JSON.stringify(loads))
  } catch {
    // Without room, the load only does not go on to the next sets.
  }
}

export interface SetPlace {
  sessionId: string
  exerciseId: string
  index: number
}
const keyOf = ({ sessionId, exerciseId, index }: SetPlace) => `${sessionId}:${exerciseId}:${index}`

/** Load a set had before it was changed, until it goes on to the next sets. Undefined when it did not change. */
export const loadBefore = (place: SetPlace): number | null | undefined => read()[keyOf(place)]

/** Only the first load counts, and only the workout under way is kept. */
export function rememberLoad(place: SetPlace, load: number | null) {
  const mine = Object.entries(read()).filter(([key]) => key.startsWith(`${place.sessionId}:`))
  write({ [keyOf(place)]: load, ...Object.fromEntries(mine) })
}

export function forgetLoad(place: SetPlace) {
  const others = read()
  delete others[keyOf(place)]
  write(others)
}
