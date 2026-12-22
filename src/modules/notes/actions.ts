import type { XpAction } from '@/shared/gamification'

export const CREATE_NOTE: XpAction = {
  id: 'notes.create',
  moduleId: 'notes',
  label: 'Anotar uma ideia',
  xp: 5,
  dailyLimit: 4,
}
