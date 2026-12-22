import type { AppModule } from '@/shared/module'
import { PlannerIcon } from '@/shared/ui'
import { COMPLETE_TASK } from './actions'
import { Screen } from './Screen'
import { TodaySummary } from './TodaySummary'

const completed = { type: 'actionCount', action: COMPLETE_TASK.id } as const

export const plannerModule: AppModule = {
  id: 'planner',
  name: 'Planejamento',
  shortName: 'Planos',
  tone: 'planner',
  icon: PlannerIcon,
  route: '/planejamento',
  Screen,
  TodaySummary,
  todaySize: 'full',
  xpActions: [COMPLETE_TASK],
  achievements: [
    { id: 'planner.first', title: 'Feito!', description: 'Conclua sua primeira tarefa', metric: completed, target: 1 },
    { id: 'planner.25', title: 'Lista em dia', description: 'Conclua 25 tarefas', metric: completed, target: 25 },
    { id: 'planner.100', title: 'Cem tarefas', description: 'Conclua 100 tarefas', metric: completed, target: 100 },
  ],
}
