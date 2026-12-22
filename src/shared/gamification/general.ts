import type { Achievement } from './types'

/** Achievements that belong to the whole app, not to one module. */
export const GENERAL_ACHIEVEMENTS: Achievement[] = [
  { id: 'general.first-day', title: 'Primeiro passo', description: 'Registre algo pela primeira vez', metric: { type: 'activeDays' }, target: 1 },
  { id: 'general.all-round', title: 'De tudo um pouco', description: 'Use quatro módulos diferentes', metric: { type: 'modulesUsed' }, target: 4 },
  { id: 'general.streak-3', title: 'Pegando o ritmo', description: 'Sequência de 3 dias', metric: { type: 'longestStreak' }, target: 3 },
  { id: 'general.streak-7', title: 'Uma semana', description: 'Sequência de 7 dias', metric: { type: 'longestStreak' }, target: 7 },
  { id: 'general.streak-30', title: 'Um mês', description: 'Sequência de 30 dias', metric: { type: 'longestStreak' }, target: 30 },
  { id: 'general.days-100', title: 'Cem dias', description: 'Use o app em 100 dias, seguidos ou não', metric: { type: 'activeDays' }, target: 100 },
  { id: 'general.level-5', title: 'Nível 5', description: 'Chegue ao nível 5', metric: { type: 'level' }, target: 5 },
  { id: 'general.level-10', title: 'Nível 10', description: 'Chegue ao nível 10', metric: { type: 'level' }, target: 10 },
]
