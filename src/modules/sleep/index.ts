import type { AppModule } from '@/shared/module'
import { SleepIcon } from '@/shared/ui'
import { LOG_NIGHT } from './actions'
import { Screen } from './Screen'
import { TodayPrompt } from './TodayPrompt'
import { TodaySummary } from './TodaySummary'

const logged = { type: 'actionCount', action: LOG_NIGHT.id } as const

export const sleepModule: AppModule = {
  id: 'sleep',
  name: 'Sono',
  shortName: 'Sono',
  tone: 'sleep',
  icon: SleepIcon,
  route: '/sono',
  Screen,
  TodaySummary,
  TodayPrompt,
  todaySize: 'full',
  xpActions: [LOG_NIGHT],
  achievements: [
    { id: 'sleep.first', title: 'Primeira noite', description: 'Registre uma noite', metric: logged, target: 1 },
    { id: 'sleep.7', title: 'Sete noites', description: 'Registre 7 noites', metric: logged, target: 7 },
    { id: 'sleep.30', title: 'Trinta noites', description: 'Registre 30 noites', metric: logged, target: 30 },
  ],
}
