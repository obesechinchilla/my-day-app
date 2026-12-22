import Dexie, { type Table, type Transaction } from 'dexie'
import { BASE_INDEXES, MIGRATIONS, type Dump, type Migration } from './migrations'
import type { Meal, Note, Setting, Task, WaterEntry, WorkoutPlan, WorkoutSession, XpEvent } from './tables'

async function upgrade(tx: Transaction, migration: Migration) {
  if (!migration.migrate) return
  const names = tx.storeNames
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
  declare meals: Table<Meal, string>
  declare water: Table<WaterEntry, string>
  declare workoutPlans: Table<WorkoutPlan, string>
  declare workoutSessions: Table<WorkoutSession, string>
  declare notes: Table<Note, string>
  declare settings: Table<Setting, string>
  declare xpEvents: Table<XpEvent, string>

  constructor(name = 'daily-app', migrations: Migration[] = MIGRATIONS) {
    super(name)
    this.version(1).stores(BASE_INDEXES)
    for (const migration of migrations) {
      this.version(migration.version)
        .stores(migration.indexes ?? {})
        .upgrade((tx) => upgrade(tx, migration))
    }
  }
}

export const db = new AppDatabase()
