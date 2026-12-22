import type { Backup } from '@/shared/db'
import { createStore } from '@/shared/lib/store'

/** What the last import replaced. Outside the screen, since the first thing to do after an import is look around. */
export const replacedData = createStore<Backup | null>(null)
