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
]

export const schemaVersion = (migrations: Migration[] = MIGRATIONS) => migrations.at(-1)?.version ?? 1

export function migrateDump(dump: Dump, from: number, migrations: Migration[] = MIGRATIONS): Dump {
  return migrations.filter((m) => m.version > from).reduce((acc, m) => m.migrate?.(acc) ?? acc, dump)
}
