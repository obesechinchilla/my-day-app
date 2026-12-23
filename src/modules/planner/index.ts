import type { AppModule } from '@/shared/module'
import { PlannerIcon, StarIcon } from '@/shared/ui'
import { ACHIEVE_GOAL, ADVANCE_GOAL, CHECK_ESSENTIAL, COMPLETE_TASK } from './actions'
import { EssentialsSummary } from './EssentialsSummary'
import { Screen } from './Screen'
import { TodaySummary } from './TodaySummary'

const completed = { type: 'actionCount', action: COMPLETE_TASK.id } as const

const checked = { type: 'actionCount', action: CHECK_ESSENTIAL.id } as const
const advanced = { type: 'actionCount', action: ADVANCE_GOAL.id } as const
const achieved = { type: 'actionCount', action: ACHIEVE_GOAL.id } as const

export const plannerModule: AppModule = {
  id: 'planner',
  name: 'Metas',
  shortName: 'Metas',
  tone: 'planner',
  icon: PlannerIcon,
  route: '/planejamento',
  Screen,
  TodaySummary,
  extraCards: [{ id: 'essentials', title: 'Essentials', tone: 'essentials', icon: StarIcon, route: '/planejamento/essentials', Summary: EssentialsSummary }],
  todaySize: 'full',
  xpActions: [COMPLETE_TASK, CHECK_ESSENTIAL, ADVANCE_GOAL, ACHIEVE_GOAL],
  achievements: [
    { id: 'planner.first', title: 'Feito!', description: 'Conclua sua primeira tarefa', metric: completed, target: 1 },
    { id: 'planner.25', title: 'Lista em dia', description: 'Conclua 25 tarefas', metric: completed, target: 25 },
    { id: 'planner.100', title: 'Cem tarefas', description: 'Conclua 100 tarefas', metric: completed, target: 100 },
    { id: 'planner.essential-first', title: 'O essencial', description: 'Marque um hábito dos Essentials', metric: checked, target: 1 },
    { id: 'planner.essential-100', title: 'Cem essenciais', description: 'Marque hábitos 100 vezes', metric: checked, target: 100 },
    { id: 'planner.advance-first', title: 'Primeiro passo na meta', description: 'Registre um avanço', metric: advanced, target: 1 },
    { id: 'planner.advance-50', title: 'Passo a passo', description: 'Registre 50 avanços', metric: advanced, target: 50 },
    { id: 'planner.achieve-first', title: 'Primeira meta conquistada', description: 'Conquiste uma meta', metric: achieved, target: 1 },
    { id: 'planner.achieve-5', title: 'Cinco conquistas', description: 'Conquiste 5 metas', metric: achieved, target: 5 },
  ],
}
