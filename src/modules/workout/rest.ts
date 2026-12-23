/** Rest between sets, in seconds. */
export const REST_STEP = 15
export const REST_MAX = 600
export const REST_DURATIONS = Array.from({ length: REST_MAX / REST_STEP }, (_, i) => (i + 1) * REST_STEP)

/** How long "Descanso concluído" stays on screen. */
const DONE_MS = 60_000

/** Multiple of the step, from 15 s to 10 min. */
export const clampRest = (seconds: number) =>
  Math.min(REST_MAX, Math.max(REST_STEP, Math.round(seconds / REST_STEP) * REST_STEP))

export interface RestStatus {
  phase: 'idle' | 'running' | 'done'
  /** Left to rest; 0 unless running. */
  seconds: number
  /** Until the next change on screen; null when nothing will change. */
  nextMs: number | null
}

const IDLE: RestStatus = { phase: 'idle', seconds: 0, nextMs: null }

/** Always from the end instant, never from counted ticks: phones stop timers while asleep. */
export function restStatus(endsAt: number | null, now: number): RestStatus {
  if (endsAt === null) return IDLE
  const left = endsAt - now
  // More than the longest rest: the clock of the phone went back.
  if (left > REST_MAX * 1000 || left <= -DONE_MS) return IDLE
  if (left <= 0) return { phase: 'done', seconds: 0, nextMs: left + DONE_MS }
  return { phase: 'running', seconds: Math.ceil(left / 1000), nextMs: left % 1000 || 1000 }
}

/** Moves the end of a running rest, between "now" and the longest rest. */
export const shiftRest = (endsAt: number, now: number, seconds: number) =>
  Math.min(now + REST_MAX * 1000, Math.max(now, endsAt + seconds * 1000))

/** "1:30" */
export const formatClock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
