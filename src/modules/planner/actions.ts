import type { XpAction } from '@/shared/gamification'

export const COMPLETE_TASK: XpAction = {
  id: 'planner.complete',
  moduleId: 'planner',
  label: 'Concluir uma tarefa',
  xp: 10,
  dailyLimit: 6,
}
