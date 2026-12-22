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

export const CREATE_RECIPE: XpAction = {
  id: 'calories.recipe',
  moduleId: 'calories',
  label: 'Criar uma receita',
  xp: 10,
  dailyLimit: 2,
}

/** Rewards planning ahead, whatever the number of portions. */
export const PREPARE_BATCH: XpAction = {
  id: 'calories.prep',
  moduleId: 'calories',
  label: 'Preparar marmitas',
  xp: 15,
  dailyLimit: 1,
}
