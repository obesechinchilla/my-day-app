import type { XpAction } from '@/shared/gamification'

/** Rewards registering a workout, whatever the load. */
export const LOG_WORKOUT: XpAction = {
  id: 'workout.log',
  moduleId: 'workout',
  label: 'Registrar um treino',
  xp: 40,
  dailyLimit: 1,
}
