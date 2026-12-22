let context: AudioContext | null = null

/**
 * Phones only allow sound that starts from a tap. To play one later, e.g. when a timer ends,
 * call this inside the tap that starts the wait.
 */
export function prepareSound(): void {
  try {
    context ??= new AudioContext()
    context.resume().catch(() => {})
  } catch {
    // No audio on this device: sounds are always optional.
  }
}

/** Two short notes. The caller checks the user's preference: sounds are off by default. */
export function playChime(): void {
  prepareSound()
  if (!context) return
  try {
    for (const [i, frequency] of [660, 880].entries()) {
      const start = context.currentTime + i * 0.09
      const oscillator = context.createOscillator()
      const gain = context.createGain()
      oscillator.frequency.value = frequency
      gain.gain.setValueAtTime(0.08, start)
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.18)
      oscillator.connect(gain).connect(context.destination)
      oscillator.start(start)
      oscillator.stop(start + 0.2)
    }
  } catch {
    // Same as above.
  }
}
