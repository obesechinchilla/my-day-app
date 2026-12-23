import type { XpAction } from '@/shared/gamification'

export const COMPLETE_TASK: XpAction = {
  id: 'planner.complete',
  moduleId: 'planner',
  label: 'Concluir uma tarefa',
  xp: 10,
  dailyLimit: 6,
}

export const CHECK_ESSENTIAL: XpAction = {
  id: 'planner.essential',
  moduleId: 'planner',
  label: 'Marcar um hábito dos Essentials',
  xp: 5,
  dailyLimit: 5,
}

export const ADVANCE_GOAL: XpAction = {
  id: 'planner.advance',
  moduleId: 'planner',
  label: 'Registrar um avanço',
  xp: 5,
  dailyLimit: 4,
}

export const ACHIEVE_GOAL: XpAction = {
  id: 'planner.achieve',
  moduleId: 'planner',
  label: 'Conquistar uma meta',
  xp: 0,
  dailyLimit: 1,
}
