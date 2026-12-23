/** An action that gives XP. Reward the habit (registering), never the result. */
export interface XpAction {
  /** `<moduleId>.<verb>`, e.g. `notes.create`. Never change it after release. */
  id: string
  moduleId: string
  /** Shown to the user, e.g. "Criar uma nota". */
  label: string
  /** 0 for a milestone that only counts for achievements, e.g. reaching a goal: results give no XP. */
  xp: number
  /** How many times per day this action gives XP. Later ones are recorded with 0 XP. */
  dailyLimit: number
}

export type Metric =
  | { type: 'actionCount'; action: string }
  | { type: 'activeDays'; moduleId?: string }
  | { type: 'longestStreak' }
  | { type: 'level' }
  /** Distinct modules with at least one action. */
  | { type: 'modulesUsed' }

export interface Achievement {
  id: string
  title: string
  description: string
  metric: Metric
  target: number
}
