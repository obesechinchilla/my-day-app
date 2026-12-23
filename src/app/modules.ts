import { caloriesModule } from '@/modules/calories'
import { notesModule } from '@/modules/notes'
import { plannerModule } from '@/modules/planner'
import { sleepModule } from '@/modules/sleep'
import { workoutModule } from '@/modules/workout'
import { GENERAL_ACHIEVEMENTS } from '@/shared/gamification'
import type { AppModule } from '@/shared/module'

/** To add a module: create its folder, add it here and declare its tables in shared/db. */
export const MODULES: AppModule[] = [plannerModule, caloriesModule, workoutModule, notesModule, sleepModule]

export const ALL_ACHIEVEMENTS = [...GENERAL_ACHIEVEMENTS, ...MODULES.flatMap((m) => m.achievements)]
