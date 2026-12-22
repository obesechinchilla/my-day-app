import { isDay, type Day } from '@/shared/lib/dates'

/* ---------- Record types ---------- */

export interface Task {
  id: string
  title: string
  day: Day
  /** `HH:MM` or null when the task has no time. */
  time: string | null
  completedAt: string | null
  createdAt: string
}

/** In grams. */
export interface Macros {
  carbs: number
  protein: number
  fat: number
}

export interface FoodWeight {
  grams: number
  /** Calories in 100 g, as printed on labels. */
  kcalPer100g: number
  /** Null when the user typed the calories, which come without macros. */
  macrosPer100g: Macros | null
}

export interface Meal {
  id: string
  name: string
  kcal: number
  /** How `kcal` was calculated; null when it was typed directly. */
  weight: FoodWeight | null
  day: Day
  time: string
  createdAt: string
}

export interface WaterEntry {
  id: string
  ml: number
  day: Day
  time: string
  createdAt: string
}

export interface PlanExercise {
  id: string
  name: string
  sets: number
  reps: number
  /** Load in kg; null for body weight or not set. */
  load: number | null
}

export interface WorkoutPlan {
  id: string
  name: string
  exercises: PlanExercise[]
  createdAt: string
  updatedAt: string
}

export interface SessionSet {
  reps: number | null
  load: number | null
  done: boolean
}

export interface SessionExercise {
  /** Id of the exercise in the plan; links a session to earlier ones. */
  exerciseId: string
  name: string
  sets: SessionSet[]
}

export interface WorkoutSession {
  id: string
  planId: string
  /** Copied so history survives renaming or deleting the plan. */
  planName: string
  day: Day
  startedAt: string
  /** Null while the workout is in progress. */
  finishedAt: string | null
  exercises: SessionExercise[]
}

export interface Note {
  id: string
  body: string
  title: string
  tags: string[]
  createdAt: string
  updatedAt: string
}

export interface Setting {
  key: string
  value: unknown
}

export interface XpEvent {
  /** `<action>:<recordId>`; the same record never scores twice for one action. */
  id: string
  action: string
  moduleId: string
  recordId: string
  day: Day
  at: string
  /** Rule values copied from the action, so later rule changes don't rewrite history. */
  xp: number
  dailyLimit: number
}

/* ---------- Validation (used when importing a backup) ---------- */

type Row = Record<string, unknown>
type Check = (value: unknown) => boolean

const str: Check = (v) => typeof v === 'string'
const bool: Check = (v) => typeof v === 'boolean'
const num: Check = (v) => typeof v === 'number' && Number.isFinite(v) && v >= 0
const time: Check = (v) => typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v)
const instant: Check = (v) => typeof v === 'string' && !Number.isNaN(Date.parse(v))
const id: Check = (v) => typeof v === 'string' && v.length > 0
const nullable = (check: Check): Check => (v) => v === null || check(v)
const list = (check: Check): Check => (v) => Array.isArray(v) && v.every(check)
const shape = (fields: Record<string, Check>): Check => (v) =>
  typeof v === 'object' && v !== null && Object.entries(fields).every(([k, check]) => check((v as Row)[k]))

/* ---------- Tables: a new module declares its own here ---------- */

export interface TableDef {
  /** Dexie index string of the current version. */
  indexes: string
  isValid: Check
}

export const TABLES = {
  tasks: {
    indexes: 'id, day',
    isValid: shape({ id, title: str, day: isDay, time: nullable(time), completedAt: nullable(instant), createdAt: instant }),
  },
  meals: {
    indexes: 'id, day, createdAt',
    isValid: shape({ id, name: str, kcal: num, weight: nullable(shape({ grams: num, kcalPer100g: num, macrosPer100g: nullable(shape({ carbs: num, protein: num, fat: num })) })), day: isDay, time, createdAt: instant }),
  },
  water: {
    indexes: 'id, day, createdAt',
    isValid: shape({ id, ml: num, day: isDay, time, createdAt: instant }),
  },
  workoutPlans: {
    indexes: 'id, createdAt',
    isValid: shape({
      id,
      name: str,
      exercises: list(shape({ id, name: str, sets: num, reps: num, load: nullable(num) })),
      createdAt: instant,
      updatedAt: instant,
    }),
  },
  workoutSessions: {
    indexes: 'id, planId, day, startedAt',
    isValid: shape({
      id,
      planId: str,
      planName: str,
      day: isDay,
      startedAt: instant,
      finishedAt: nullable(instant),
      exercises: list(
        shape({ exerciseId: str, name: str, sets: list(shape({ reps: nullable(num), load: nullable(num), done: bool })) }),
      ),
    }),
  },
  notes: {
    indexes: 'id, updatedAt',
    isValid: shape({ id, body: str, title: str, tags: list(str), createdAt: instant, updatedAt: instant }),
  },
  settings: { indexes: 'key', isValid: shape({ key: id }) },
  xpEvents: {
    indexes: 'id, day, recordId',
    isValid: shape({ id, action: str, moduleId: str, recordId: str, day: isDay, at: instant, xp: num, dailyLimit: num }),
  },
} satisfies Record<string, TableDef>

export type TableName = keyof typeof TABLES
export const TABLE_NAMES = Object.keys(TABLES) as TableName[]
