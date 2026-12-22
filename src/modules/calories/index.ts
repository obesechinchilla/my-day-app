import type { AppModule } from '@/shared/module'
import { CaloriesIcon } from '@/shared/ui'
import { LOG_MEAL } from './actions'
import { Screen } from './Screen'
import { TodaySummary } from './TodaySummary'

const logged = { type: 'actionCount', action: LOG_MEAL.id } as const

export const caloriesModule: AppModule = {
  id: 'calories',
  name: 'Calorias',
  shortName: 'Calorias',
  tone: 'calories',
  icon: CaloriesIcon,
  route: '/calorias',
  Screen,
  TodaySummary,
  todaySize: 'half',
  xpActions: [LOG_MEAL],
  achievements: [
    { id: 'calories.first', title: 'Primeira refeição', description: 'Registre uma refeição', metric: logged, target: 1 },
    { id: 'calories.days-7', title: 'Prato cheio', description: 'Registre refeições em 7 dias', metric: { type: 'activeDays', moduleId: 'calories' }, target: 7 },
    { id: 'calories.100', title: 'Cem refeições', description: 'Registre 100 refeições', metric: logged, target: 100 },
  ],
}
