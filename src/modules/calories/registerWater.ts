import type { Day } from '@/shared/lib/dates'
import { showToast } from '@/shared/ui'
import { addWater, deleteWater, formatWater } from './water'

/** Saves at once and offers undo. */
export async function registerWater(day: Day, ml: number): Promise<void> {
  const id = await addWater(day, ml)
  showToast(`Água registrada: ${formatWater(ml)}`, { undo: () => deleteWater(id) })
}
