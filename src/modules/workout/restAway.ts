import { playChime } from '@/shared/lib/sound'
import { showToast } from '@/shared/ui'

/** Found out later than this (the phone was asleep): the warning would only confuse. */
export const CHIME_LATE_MS = 3000

let timer: ReturnType<typeof setTimeout> | undefined

/** Someone came back to the workout, which has its own warning, or the rest is over. */
export const stopRestAway = () => clearTimeout(timer)

/** Warns about the end of the rest while another screen is open. */
export function watchRestAway(endsAt: number, sound: boolean): void {
  stopRestAway()
  if (endsAt <= Date.now()) return
  timer = setTimeout(() => {
    if (Date.now() - endsAt > CHIME_LATE_MS) return
    if (sound) playChime()
    showToast('Descanso concluído', { waits: true })
  }, endsAt - Date.now())
}
