import type { AppModule } from '@/shared/module'
import { NotesIcon } from '@/shared/ui'
import { CREATE_NOTE } from './actions'
import { QuickCapture } from './QuickCapture'
import { Screen } from './Screen'
import { TodaySummary } from './TodaySummary'

const created = { type: 'actionCount', action: CREATE_NOTE.id } as const

export const notesModule: AppModule = {
  id: 'notes',
  name: 'Notas Fugazes',
  shortName: 'Fugazes',
  tone: 'notes',
  icon: NotesIcon,
  route: '/notas',
  Screen,
  TodaySummary,
  todaySize: 'full',
  QuickCapture,
  xpActions: [CREATE_NOTE],
  achievements: [
    { id: 'notes.first', title: 'Primeira ideia', description: 'Escreva uma nota', metric: created, target: 1 },
    { id: 'notes.10', title: 'Caderno aberto', description: 'Escreva 10 notas', metric: created, target: 10 },
    { id: 'notes.50', title: 'Cinquenta notas', description: 'Escreva 50 notas', metric: created, target: 50 },
  ],
}
