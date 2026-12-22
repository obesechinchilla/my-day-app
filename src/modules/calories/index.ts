import type { AppModule } from '@/shared/module'
import { CaloriesIcon } from '@/shared/ui'
import { LOG_MEAL, LOG_WATER } from './actions'
import { Screen } from './Screen'
import { TodaySummary } from './TodaySummary'

const logged = { type: 'actionCount', action: LOG_MEAL.id } as const
const drank = { type: 'actionCount', action: LOG_WATER.id } as const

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
  xpActions: [LOG_MEAL, LOG_WATER],
  achievements: [
    { id: 'calories.first', title: 'Primeira refeição', description: 'Registre uma refeição', metric: logged, target: 1 },
    { id: 'calories.days-7', title: 'Prato cheio', description: 'Registre refeições ou água em 7 dias', metric: { type: 'activeDays', moduleId: 'calories' }, target: 7 },
    { id: 'calories.100', title: 'Cem refeições', description: 'Registre 100 refeições', metric: logged, target: 100 },
    { id: 'calories.water-first', title: 'Primeiro gole', description: 'Registre água pela primeira vez', metric: drank, target: 1 },
    { id: 'calories.water-100', title: 'Fonte constante', description: 'Registre água 100 vezes', metric: drank, target: 100 },
  ],
}
