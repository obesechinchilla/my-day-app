import type { XpAction } from '@/shared/gamification'

/** Rewards registering, whatever the amount of calories. */
export const LOG_MEAL: XpAction = {
  id: 'calories.log',
  moduleId: 'calories',
  label: 'Registrar uma refeição',
  xp: 10,
  dailyLimit: 4,
}

/** Rewards registering, whatever the amount of water. */
export const LOG_WATER: XpAction = {
  id: 'calories.water',
  moduleId: 'calories',
  label: 'Registrar água',
  xp: 5,
  dailyLimit: 4,
}
