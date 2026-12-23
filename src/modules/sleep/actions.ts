import type { XpAction } from '@/shared/gamification'

/** Rewards registering the night, however long it was. */
export const LOG_NIGHT: XpAction = { id: 'sleep.log', moduleId: 'sleep', label: 'Registrar uma noite', xp: 10, dailyLimit: 1 }
