import type { AppModule } from '@/shared/module'
import { WorkoutIcon } from '@/shared/ui'
import { LOG_WORKOUT } from './actions'
import { Screen } from './Screen'
import { TodaySummary } from './TodaySummary'

const logged = { type: 'actionCount', action: LOG_WORKOUT.id } as const

export const workoutModule: AppModule = {
  id: 'workout',
  name: 'Academia',
  shortName: 'Academia',
  tone: 'workout',
  icon: WorkoutIcon,
  route: '/academia',
  Screen,
  TodaySummary,
  todaySize: 'half',
  xpActions: [LOG_WORKOUT],
  achievements: [
    { id: 'workout.first', title: 'Primeiro treino', description: 'Registre um treino', metric: logged, target: 1 },
    { id: 'workout.10', title: 'Dez treinos', description: 'Registre 10 treinos', metric: logged, target: 10 },
    { id: 'workout.50', title: 'Cinquenta treinos', description: 'Registre 50 treinos', metric: logged, target: 50 },
  ],
}
