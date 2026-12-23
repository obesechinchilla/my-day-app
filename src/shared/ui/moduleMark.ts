import { createContext } from 'react'
import type { AppModule } from '@/shared/module'

/** The module on screen, so its first screens carry its icon and colour. Given by `app/`. */
export const ModuleMark = createContext<Pick<AppModule, 'icon' | 'tone'> | null>(null)
