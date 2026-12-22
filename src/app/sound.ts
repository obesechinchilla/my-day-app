import { getSetting } from '@/shared/db'

export const SOUND_KEY = 'app.sound'

/** Two short notes. Off by default. */
export async function playRewardSound(force = false) {
  if (!force && !(await getSetting(SOUND_KEY, false))) return
  try {
    const context = new AudioContext()
    ;[660, 880].forEach((frequency, i) => {
      const start = context.currentTime + i * 0.09
      const oscillator = context.createOscillator()
      const gain = context.createGain()
      oscillator.frequency.value = frequency
      gain.gain.setValueAtTime(0.08, start)
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.18)
      oscillator.connect(gain).connect(context.destination)
      oscillator.start(start)
      oscillator.stop(start + 0.2)
    })
    setTimeout(() => void context.close(), 600)
  } catch {
    // No audio on this device: the visual reward is enough.
  }
}
