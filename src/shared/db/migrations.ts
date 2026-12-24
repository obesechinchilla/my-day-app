/** Every table as plain rows. */
export type Dump = Record<string, unknown[]>

export interface Migration {
  /** Schema version this migration produces. */
  version: number
  /** Dexie index changes of this version; null drops a table. */
  indexes?: Record<string, string | null>
  /** Converts rows from the previous version. Must be pure. */
  migrate?: (dump: Dump) => Dump
}

/**
 * The first version of the schema. FROZEN: never edit it.
 * To change the format: add an entry to MIGRATIONS, update TABLES and add a test.
 * The same function upgrades the phone's database and old backup files.
 */
export const BASE_INDEXES: Record<string, string> = {
  tasks: 'id, day',
  meals: 'id, day, createdAt',
  workoutPlans: 'id, createdAt',
  workoutSessions: 'id, planId, day, startedAt',
  notes: 'id, updatedAt',
  settings: 'key',
  xpEvents: 'id, day, recordId',
}

export const MIGRATIONS: Migration[] = [
  // Water log, a new empty table.
  { version: 2, indexes: { water: 'id, day, createdAt' } },
  // Meals can be calculated from the weight of the food.
  { version: 3, migrate: (dump) => ({ ...dump, meals: (dump.meals ?? []).map((meal) => ({ ...(meal as object), weight: null })) }) },
  // Repeating tasks, recipes, prepared portions and shopping list.
  {
    version: 4,
    indexes: {
      tasks: 'id, day, repeatId',
      taskRepeats: 'id',
      meals: 'id, day, createdAt, batchId',
      recipes: 'id',
      batches: 'id, recipeId',
      shoppingItems: 'id',
    },
    migrate: (dump) => ({
      ...dump,
      tasks: (dump.tasks ?? []).map((task) => ({ ...(task as object), repeatId: null })),
      meals: (dump.meals ?? []).map((meal) => ({ ...(meal as object), batchId: null })),
    }),
  },
  // Repetitions in reserve, rest of each exercise, and notes that can be pinned, reviewed and locked.
  {
    version: 5,
    migrate: (dump) => {
      const withRest = (row: unknown, change = (exercise: object) => exercise) => {
        // A damaged file goes on as it is: the check after the migrations refuses it.
        const { exercises } = (row ?? {}) as { exercises?: unknown }
        if (!Array.isArray(exercises)) return row
        return { ...(row as object), exercises: exercises.map((e: object) => change({ ...e, restSeconds: null })) }
      }
      const withRir = (exercise: object) => {
        const { sets } = exercise as { sets?: unknown }
        return Array.isArray(sets) ? { ...exercise, sets: sets.map((set: object) => ({ ...set, rir: null })) } : exercise
      }
      return {
        ...dump,
        workoutPlans: (dump.workoutPlans ?? []).map((plan) => withRest(plan)),
        workoutSessions: (dump.workoutSessions ?? []).map((session) => withRest(session, withRir)),
        notes: (dump.notes ?? []).map((note) => ({ ...(note as object), pinned: false, reviewedAt: null, secret: null })),
      }
    },
  },
  // Goals, their advances, and the goal of each task.
  {
    version: 6,
    indexes: { tasks: 'id, day, repeatId, goalId', goals: 'id', goalAdvances: 'id, goalId' },
    migrate: (dump) => ({
      ...dump,
      tasks: (dump.tasks ?? []).map((task) => ({ ...(task as object), goalId: null })),
      taskRepeats: (dump.taskRepeats ?? []).map((repeat) => ({ ...(repeat as object), goalId: null })),
    }),
  },
  // Workouts without a plan, such as running.
  { version: 7, indexes: { activities: 'id, day' } },
  // Sleep.
  { version: 8, indexes: { nights: 'id, day' } },
  // Daily habits.
  { version: 9, indexes: { essentials: 'id', essentialChecks: 'id, essentialId, day' } },
  // Look of the tags, and images in notes.
  { version: 10, indexes: { tags: 'id', noteImages: 'id, noteId' } },
]

export const schemaVersion = (migrations: Migration[] = MIGRATIONS) => migrations.at(-1)?.version ?? 1

export function migrateDump(dump: Dump, from: number, migrations: Migration[] = MIGRATIONS): Dump {
  return migrations.filter((m) => m.version > from).reduce((acc, m) => m.migrate?.(acc) ?? acc, dump)
}
