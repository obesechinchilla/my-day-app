import { isDay, type Day } from '@/shared/lib/dates'

/* ---------- Record types ---------- */

export interface Task {
  id: string
  title: string
  day: Day
  /** `HH:MM` or null when the task has no time. */
  time: string | null
  completedAt: string | null
  /** Rule that created the task; null for a single task. */
  repeatId: string | null
  /** Goal it brings closer: once completed, it is one of its advances. */
  goalId: string | null
  createdAt: string
}

/** A task that comes back on some days of the week. Each day gets its own `Task`. */
export interface TaskRepeat {
  id: string
  title: string
  time: string | null
  /** 0 is Sunday, as in `Date.getDay()`. */
  weekdays: number[]
  startDay: Day
  /** Last day, included; null while it goes on. */
  endDay: Day | null
  /** Days whose task was deleted, so it is not created again. */
  skippedDays: Day[]
  /** Goes to each task it creates. */
  goalId: string | null
  createdAt: string
}

export type GoalHorizon = 'short' | 'medium' | 'long'

export interface Goal {
  id: string
  name: string
  horizon: GoalHorizon
  targetDay: Day | null
  /** For goals that can be counted, e.g. 20 books. */
  targetCount: number | null
  /** Bigger goal it is part of, which has none above it. */
  parentId: string | null
  /** Shown on "Hoje". */
  focused: boolean
  status: 'active' | 'achieved' | 'setAside'
  closedAt: string | null
  createdAt: string
}

/** Something done for a goal. Completed tasks also count, but are not copied here. */
export interface GoalAdvance {
  id: string
  goalId: string
  text: string
  /** How much it adds to the count of the goal. */
  amount: number
  day: Day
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
  /** Prepared batch this portion came from. */
  batchId: string | null
  day: Day
  time: string
  createdAt: string
}

export interface RecipeIngredient {
  id: string
  name: string
  grams: number
  kcalPer100g: number
  macrosPer100g: Macros | null
}

export interface Recipe {
  id: string
  name: string
  ingredients: RecipeIngredient[]
  servings: number
  /** Weight of the finished food; null when it was not weighed. */
  cookedGrams: number | null
  instructions: string
  createdAt: string
  updatedAt: string
}

/** Portions prepared in advance. The ones left are `servings` minus the meals with its id. */
export interface Batch {
  id: string
  recipeId: string
  /** Copied, with the portion, so changing the recipe does not change what is in the fridge. */
  name: string
  day: Day
  servings: number
  portion: FoodWeight
  /** Set when the user closes it before eating every portion. */
  finishedAt: string | null
  createdAt: string
}

export interface ShoppingItem {
  id: string
  name: string
  grams: number | null
  checkedAt: string | null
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
  /** Rest after each set; null for the one chosen for the whole app. */
  restSeconds: number | null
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
  /** Repetitions in reserve: how many more could have been done. Null when not noted. */
  rir: number | null
  done: boolean
}

export interface SessionExercise {
  /** Id of the exercise in the plan; links a session to earlier ones. */
  exerciseId: string
  name: string
  /** Copied from the plan. */
  restSeconds: number | null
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

export type ActivityKind = 'run' | 'jiujitsu'

/** A workout without a plan of exercises. Only the kind and the day are always known. */
export interface Activity {
  id: string
  kind: ActivityKind
  day: Day
  minutes: number | null
  /** Only for kinds with a distance. */
  km: number | null
  notes: string
  createdAt: string
}

/** A habit for every day, on the "Essentials" card. */
export interface Essential {
  id: string
  name: string
  /** Set when it leaves the list. What was done stays. */
  endedAt: string | null
  createdAt: string
}

/** The habit was done on that day. */
export interface EssentialCheck {
  /** `essentialId|day`, so a day is never counted twice. */
  id: string
  essentialId: string
  day: Day
  createdAt: string
}

export interface Night {
  id: string
  /** Day of waking up. At most one night for each. */
  day: Day
  /** `HH:MM`, on the evening before or already on `day`. */
  bedTime: string
  wakeTime: string
  createdAt: string
}

/** Text encrypted with a password. The salt also tells which password it was. All in base64. */
export interface NoteSecret {
  salt: string
  iterations: number
  iv: string
  data: string
}

export interface Note {
  id: string
  /** Markdown. Empty while the note is locked. */
  body: string
  title: string
  tags: string[]
  pinned: boolean
  /** When it was dealt with; null while it waits for a review. */
  reviewedAt: string | null
  /** The body, when locked. */
  secret: NoteSecret | null
  createdAt: string
  updatedAt: string
}

/** Look of a tag. Tags in use without a row have the default one. */
export interface Tag {
  /** The name without accents or capitals, which is how tags are compared. */
  id: string
  name: string
  color: string
  /** Key of a drawn icon, or an emoji. */
  icon: string | null
  createdAt: string
}

/** Kept as text, so it goes in the JSON copy and can be encrypted like the note. */
export interface NoteImage {
  id: string
  /** Or `capture`, while its note is not saved. */
  noteId: string
  /** `data:image/...`. Empty while the note is locked. */
  data: string
  secret: NoteSecret | null
  createdAt: string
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
const oneOf = (...values: string[]): Check => (v) => values.includes(v as string)
const nullable = (check: Check): Check => (v) => v === null || check(v)
const list = (check: Check): Check => (v) => Array.isArray(v) && v.every(check)
const macros: Check = (v) => shape({ carbs: num, protein: num, fat: num })(v)
const shape = (fields: Record<string, Check>): Check => (v) =>
  typeof v === 'object' && v !== null && Object.entries(fields).every(([k, check]) => check((v as Row)[k]))

const foodWeight = shape({ grams: num, kcalPer100g: num, macrosPer100g: nullable(macros) })
const noteSecret = shape({ salt: str, iterations: num, iv: str, data: str })
const imageData: Check = (v) => v === '' || (typeof v === 'string' && v.startsWith('data:image/'))
const weekday: Check = (v) => Number.isInteger(v) && Number(v) >= 0 && Number(v) <= 6

/* ---------- Tables: a new module declares its own here ---------- */

export interface TableDef {
  /** Dexie index string of the current version. */
  indexes: string
  isValid: Check
}

export const TABLES = {
  tasks: {
    indexes: 'id, day, repeatId, goalId',
    isValid: shape({
      id,
      title: str,
      day: isDay,
      time: nullable(time),
      completedAt: nullable(instant),
      repeatId: nullable(str),
      goalId: nullable(str),
      createdAt: instant,
    }),
  },
  taskRepeats: {
    indexes: 'id',
    isValid: shape({
      id,
      title: str,
      time: nullable(time),
      weekdays: list(weekday),
      startDay: isDay,
      endDay: nullable(isDay),
      skippedDays: list(isDay),
      goalId: nullable(str),
      createdAt: instant,
    }),
  },
  goals: {
    indexes: 'id',
    isValid: shape({
      id,
      name: str,
      horizon: oneOf('short', 'medium', 'long'),
      targetDay: nullable(isDay),
      targetCount: nullable(num),
      parentId: nullable(str),
      focused: bool,
      status: oneOf('active', 'achieved', 'setAside'),
      closedAt: nullable(instant),
      createdAt: instant,
    }),
  },
  goalAdvances: {
    indexes: 'id, goalId',
    isValid: shape({ id, goalId: str, text: str, amount: num, day: isDay, createdAt: instant }),
  },
  meals: {
    indexes: 'id, day, createdAt, batchId',
    isValid: shape({ id, name: str, kcal: num, weight: nullable(foodWeight), batchId: nullable(str), day: isDay, time, createdAt: instant }),
  },
  recipes: {
    indexes: 'id',
    isValid: shape({
      id,
      name: str,
      ingredients: list(shape({ id, name: str, grams: num, kcalPer100g: num, macrosPer100g: nullable(macros) })),
      servings: num,
      cookedGrams: nullable(num),
      instructions: str,
      createdAt: instant,
      updatedAt: instant,
    }),
  },
  batches: {
    indexes: 'id, recipeId',
    isValid: shape({
      id,
      recipeId: str,
      name: str,
      day: isDay,
      servings: num,
      portion: foodWeight,
      finishedAt: nullable(instant),
      createdAt: instant,
    }),
  },
  shoppingItems: {
    indexes: 'id',
    isValid: shape({ id, name: str, grams: nullable(num), checkedAt: nullable(instant), createdAt: instant }),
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
      exercises: list(shape({ id, name: str, sets: num, reps: num, load: nullable(num), restSeconds: nullable(num) })),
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
        shape({
          exerciseId: str,
          name: str,
          restSeconds: nullable(num),
          sets: list(shape({ reps: nullable(num), load: nullable(num), rir: nullable(num), done: bool })),
        }),
      ),
    }),
  },
  activities: {
    indexes: 'id, day',
    isValid: shape({
      id,
      kind: oneOf('run', 'jiujitsu'),
      day: isDay,
      minutes: nullable(num),
      km: nullable(num),
      notes: str,
      createdAt: instant,
    }),
  },
  essentials: {
    indexes: 'id',
    isValid: shape({ id, name: str, endedAt: nullable(instant), createdAt: instant }),
  },
  essentialChecks: {
    indexes: 'id, essentialId, day',
    isValid: shape({ id, essentialId: str, day: isDay, createdAt: instant }),
  },
  nights: {
    indexes: 'id, day',
    isValid: shape({ id, day: isDay, bedTime: time, wakeTime: time, createdAt: instant }),
  },
  notes: {
    indexes: 'id, updatedAt',
    isValid: shape({
      id,
      body: str,
      title: str,
      tags: list(str),
      pinned: bool,
      reviewedAt: nullable(instant),
      secret: nullable(noteSecret),
      createdAt: instant,
      updatedAt: instant,
    }),
  },
  tags: {
    indexes: 'id',
    isValid: shape({ id, name: id, color: str, icon: nullable(str), createdAt: instant }),
  },
  noteImages: {
    indexes: 'id, noteId',
    isValid: shape({ id, noteId: str, data: imageData, secret: nullable(noteSecret), createdAt: instant }),
  },
  settings: { indexes: 'key', isValid: shape({ key: id }) },
  xpEvents: {
    indexes: 'id, day, recordId',
    isValid: shape({ id, action: str, moduleId: str, recordId: str, day: isDay, at: instant, xp: num, dailyLimit: num }),
  },
} satisfies Record<string, TableDef>

/** Owner of the images of a note not saved yet. */
export const CAPTURE_ID = 'capture'

/** Part of something still being written on this device, like the drafts of texts: it stays out of the copies. */
export const isUnfinished = (table: TableName, row: unknown): boolean => table === 'noteImages' && (row as NoteImage).noteId === CAPTURE_ID

export type TableName = keyof typeof TABLES
export const TABLE_NAMES = Object.keys(TABLES) as TableName[]
