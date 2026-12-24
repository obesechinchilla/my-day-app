import Dexie, { type Table, type Transaction } from 'dexie'
import { BASE_INDEXES, MIGRATIONS, type Dump, type Migration } from './migrations'
import type {
  Activity,
  Batch,
  Essential,
  EssentialCheck,
  Goal,
  GoalAdvance,
  Meal,
  Night,
  Note,
  NoteImage,
  Recipe,
  Setting,
  ShoppingItem,
  Tag,
  Task,
  TaskRepeat,
  WaterEntry,
  WorkoutPlan,
  WorkoutSession,
  XpEvent,
} from './tables'

/** Tables that exist at `version`. When several versions are skipped, the transaction also names later ones. */
function tablesAt(version: number, migrations: Migration[]): string[] {
  const indexes: Record<string, string | null> = { ...BASE_INDEXES }
  for (const m of migrations) if (m.version <= version) Object.assign(indexes, m.indexes)
  return Object.keys(indexes).filter((name) => indexes[name] !== null)
}

async function upgrade(tx: Transaction, migration: Migration, migrations: Migration[]) {
  if (!migration.migrate) return
  const names = tablesAt(migration.version, migrations)
  const dump: Dump = {}
  for (const name of names) dump[name] = await tx.table(name).toArray()
  const next = migration.migrate(structuredClone(dump))
  for (const name of names) {
    await tx.table(name).clear()
    await tx.table(name).bulkAdd(next[name] ?? [])
  }
}

export class AppDatabase extends Dexie {
  declare tasks: Table<Task, string>
  declare taskRepeats: Table<TaskRepeat, string>
  declare goals: Table<Goal, string>
  declare goalAdvances: Table<GoalAdvance, string>
  declare recipes: Table<Recipe, string>
  declare batches: Table<Batch, string>
  declare shoppingItems: Table<ShoppingItem, string>
  declare meals: Table<Meal, string>
  declare water: Table<WaterEntry, string>
  declare workoutPlans: Table<WorkoutPlan, string>
  declare workoutSessions: Table<WorkoutSession, string>
  declare activities: Table<Activity, string>
  declare essentials: Table<Essential, string>
  declare essentialChecks: Table<EssentialCheck, string>
  declare nights: Table<Night, string>
  declare notes: Table<Note, string>
  declare tags: Table<Tag, string>
  declare noteImages: Table<NoteImage, string>
  declare settings: Table<Setting, string>
  declare xpEvents: Table<XpEvent, string>

  constructor(name = 'daily-app', migrations: Migration[] = MIGRATIONS) {
    super(name)
    this.version(1).stores(BASE_INDEXES)
    for (const migration of migrations) {
      this.version(migration.version)
        .stores(migration.indexes ?? {})
        .upgrade((tx) => upgrade(tx, migration, migrations))
    }
  }
}

export const db = new AppDatabase()

// Another tab opened a newer version of the app. This one must not go on writing in the old format.
db.on('versionchange', () => {
  db.close()
  window.location.reload()
  return false
})
