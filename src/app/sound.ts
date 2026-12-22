import { getSetting } from '@/shared/db'
import { playChime } from '@/shared/lib/sound'

export const SOUND_KEY = 'app.sound'

/** Off by default. */
export async function playRewardSound(force = false) {
  if (force || (await getSetting(SOUND_KEY, false))) playChime()
}
