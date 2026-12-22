import type { Backup } from '@/shared/db'
import { createStore } from '@/shared/lib/store'

/**
 * What each import replaced, the latest last, so that going back never skips anyone's data.
 * Outside the screen, since the first thing to do after an import is look around.
 */
export const replacedData = createStore<Backup[]>([])
