import { db } from '@/shared/db'
import type { Goal, GoalAdvance, GoalHorizon } from '@/shared/db'
import { recordAction, removeRecordEvents, restoreEvents, undoAction } from '@/shared/gamification'
import { dayToDate, isDay, nowIso, toDay, today, type Day } from '@/shared/lib/dates'
import { newId } from '@/shared/lib/id'
import { parseDecimal } from '@/shared/lib/text'
import { ACHIEVE_GOAL, ADVANCE_GOAL } from './actions'

export const MAX_FOCUSED = 3
const MAX_COUNT = 1_000_000

export const HORIZONS: { value: GoalHorizon; name: string; hint: string }[] = [
  { value: 'short', name: 'Curto', hint: 'Até 1 mês' },
  { value: 'medium', name: 'Médio', hint: 'Até 6 meses' },
  { value: 'long', name: 'Longo', hint: 'Mais de 6 meses' },
]

/** Null when it is not an amount above zero. Keeps two decimals. */
export function parseCount(text: string): number | null {
  const value = parseDecimal(text)
  const rounded = value === null ? 0 : Math.round(value * 100) / 100
  return rounded > 0 && rounded <= MAX_COUNT ? rounded : null
}

/** "Último avanço hoje", "Último avanço há 3 dias". */
export function lastAdvanceText(day: Day | null, today: Day): string {
  if (day === null) return 'Nenhum avanço ainda'
  const days = Math.round((dayToDate(today).getTime() - dayToDate(day).getTime()) / 86_400_000)
  return `Último avanço ${days <= 0 ? 'hoje' : days === 1 ? 'ontem' : `há ${days} dias`}`
}

/* ---------- Reading ---------- */

export interface AdvanceView {
  id: string
  text: string
  amount: number
  day: Day
  /** Instant, to sort those of the same day. */
  at: string
  /** Null when it is a completed task. */
  advance: GoalAdvance | null
}

export interface GoalView {
  goal: Goal
  parent: Goal | null
  /** Smaller goals that are part of it. */
  children: Goal[]
  /** Latest first. */
  advances: AdvanceView[]
  /** Sum of the amounts. */
  total: number
}

/** Every goal, oldest first, with what was done for it: advances written by hand and completed tasks. */
export function listGoals(): Promise<GoalView[]> {
  return db.transaction('r', db.goals, db.goalAdvances, db.tasks, async () => {
    const goals = await db.goals.toArray()
    goals.sort((a, b) => a.createdAt.localeCompare(b.createdAt))
    const byId = new Map(goals.map((g) => [g.id, g]))
    const advances = new Map<string, AdvanceView[]>(goals.map((g) => [g.id, []]))
    for (const a of await db.goalAdvances.toArray()) {
      advances.get(a.goalId)?.push({ id: a.id, text: a.text, amount: a.amount, day: a.day, at: a.createdAt, advance: a })
    }
    // Tasks without a goal are not in this index.
    for (const t of await db.tasks.where('goalId').notEqual('').toArray()) {
      if (!t.completedAt) continue
      advances.get(t.goalId!)?.push({ id: t.id, text: t.title, amount: 1, day: toDay(new Date(t.completedAt)), at: t.completedAt, advance: null })
    }
    return goals.map((goal) => {
      const list = advances.get(goal.id)!.sort((a, b) => b.day.localeCompare(a.day) || b.at.localeCompare(a.at))
      return {
        goal,
        parent: (goal.parentId && byId.get(goal.parentId)) || null,
        children: goals.filter((g) => g.parentId === goal.id),
        advances: list,
        total: Math.round(list.reduce((sum, a) => sum + a.amount, 0) * 100) / 100,
      }
    })
  })
}

export const getGoalView = async (id: string): Promise<GoalView | null> => (await listGoals()).find((v) => v.goal.id === id) ?? null

/** Goals that `goal` can be part of. Only one level: a part has no parts. Undefined is a new goal. */
export function possibleParents(views: GoalView[], goal?: Goal): Goal[] {
  if (goal && views.some((v) => v.goal.parentId === goal.id)) return []
  return views
    .map((v) => v.goal)
    .filter((g) => g.id !== goal?.id && !g.parentId && (g.status === 'active' || g.id === goal?.parentId))
}

/* ---------- Writing goals ---------- */

export type GoalFields = Pick<Goal, 'name' | 'horizon' | 'targetDay' | 'targetCount' | 'parentId'>

/** Call it in a transaction with the goals. */
async function clean(fields: GoalFields, id?: string): Promise<GoalFields> {
  const name = fields.name.trim()
  const { horizon, targetDay, targetCount, parentId } = fields
  if (!name) throw new Error('A goal needs a name')
  if (targetDay !== null && !isDay(targetDay)) throw new Error(`Invalid day: ${targetDay}`)
  if (targetCount !== null && !(targetCount > 0 && targetCount <= MAX_COUNT)) throw new Error(`Invalid count: ${targetCount}`)
  // The bigger goal may have been deleted, or become part of another one, while this was being written.
  const parent = parentId && parentId !== id ? await db.goals.get(parentId) : undefined
  const hasParts = id !== undefined && (await db.goals.filter((g) => g.parentId === id).count()) > 0
  return { name, horizon, targetDay, targetCount, parentId: parent && !parent.parentId && !hasParts ? parent.id : null }
}

const countFocused = () => db.goals.filter((g) => g.focused).count()

/** With `focus`, it goes to "Hoje" if there is room. */
export function addGoal(fields: GoalFields, focus = false): Promise<Goal> {
  return db.transaction('rw', db.goals, async () => {
    const goal: Goal = {
      id: newId(),
      ...(await clean(fields)),
      focused: focus && (await countFocused()) < MAX_FOCUSED,
      status: 'active',
      closedAt: null,
      createdAt: nowIso(),
    }
    await db.goals.add(goal)
    return goal
  })
}

export function updateGoal(id: string, fields: GoalFields): Promise<void> {
  return db.transaction('rw', db.goals, async () => {
    await db.goals.update(id, await clean(fields, id))
  })
}

/** False when there is no room: call again with the goal that leaves. */
export function focusGoal(id: string, leaving?: string): Promise<boolean> {
  return db.transaction('rw', db.goals, async () => {
    const goal = await db.goals.get(id)
    if (!goal || goal.status !== 'active' || goal.focused) return true
    if (leaving) await db.goals.update(leaving, { focused: false })
    if ((await countFocused()) >= MAX_FOCUSED) return false
    await db.goals.update(id, { focused: true })
    return true
  })
}

export async function unfocusGoal(id: string): Promise<void> {
  await db.goals.update(id, { focused: false })
}

/** Returns the undo, or null when it was already closed. */
export function closeGoal(id: string, status: 'achieved' | 'setAside'): Promise<(() => Promise<void>) | null> {
  return db.transaction('rw', db.goals, db.xpEvents, async () => {
    const goal = await db.goals.get(id)
    if (goal?.status !== 'active') return null
    await db.goals.update(id, { status, closedAt: nowIso(), focused: false })
    if (status === 'achieved') await recordAction(ACHIEVE_GOAL, id)
    return async () => {
      await reopenGoal(id)
      if (goal.focused) await focusGoal(id)
    }
  })
}

/** Returns the undo, which keeps the day it was closed, or null when it was already open. */
export function reopenGoal(id: string): Promise<(() => Promise<void>) | null> {
  return db.transaction('rw', db.goals, db.xpEvents, async () => {
    const goal = await db.goals.get(id)
    if (!goal || goal.status === 'active') return null
    await db.goals.update(id, { status: 'active', closedAt: null })
    const events = await undoAction(ACHIEVE_GOAL, id)
    return () =>
      db.transaction('rw', db.goals, db.xpEvents, async () => {
        // It may have been deleted or closed again since.
        if ((await db.goals.get(id))?.status !== 'active') return
        await db.goals.update(id, { status: goal.status, closedAt: goal.closedAt, focused: false })
        await restoreEvents(events)
      })
  })
}

/**
 * Deletes the goal, its advances and their XP. Its tasks and smaller goals stay, without it.
 * Returns the undo, or null when it was already gone.
 */
export function deleteGoal(id: string): Promise<(() => Promise<void>) | null> {
  const tables = [db.goals, db.goalAdvances, db.tasks, db.taskRepeats, db.xpEvents]
  return db.transaction('rw', tables, async () => {
    const goal = await db.goals.get(id)
    if (!goal) return null
    const advances = await db.goalAdvances.where('goalId').equals(id).toArray()
    const events = await removeRecordEvents(id)
    for (const a of advances) events.push(...(await removeRecordEvents(a.id)))
    const parts = await db.goals.filter((g) => g.parentId === id).primaryKeys()
    const tasks = await db.tasks.where('goalId').equals(id).primaryKeys()
    const repeats = await db.taskRepeats.filter((r) => r.goalId === id).primaryKeys()
    const occurrences = new Set(await db.tasks.where('repeatId').anyOf(repeats).primaryKeys())
    for (const part of parts) await db.goals.update(part, { parentId: null })
    for (const task of tasks) await db.tasks.update(task, { goalId: null })
    for (const repeat of repeats) await db.taskRepeats.update(repeat, { goalId: null })
    /** Links again only what still has no goal: another one may have been chosen since. */
    const linkAgain = async () => {
      const withParts = new Set((await db.goals.toArray()).map((g) => g.parentId))
      // One that got parts of its own can no longer be a part.
      for (const part of parts) {
        if (!withParts.has(part)) await db.goals.where('id').equals(part).and((g) => !g.parentId).modify({ parentId: id })
      }
      await db.tasks.where('id').anyOf(tasks).and((t) => !t.goalId).modify({ goalId: id })
      const rules = await db.taskRepeats.where('id').anyOf(repeats).and((r) => !r.goalId).primaryKeys()
      await db.taskRepeats.where('id').anyOf(rules).modify({ goalId: id })
      // Days opened since the deletion were created without the goal.
      await db.tasks.where('repeatId').anyOf(rules).and((t) => !t.goalId && !occurrences.has(t.id)).modify({ goalId: id })
    }
    await db.goalAdvances.bulkDelete(advances.map((a) => a.id))
    await db.goals.delete(id)
    return () =>
      db.transaction('rw', tables, async () => {
        const parent = goal.parentId ? await db.goals.get(goal.parentId) : undefined
        const parentId = parent && !parent.parentId ? parent.id : null
        // Another goal may have taken its place on "Hoje".
        await db.goals.put({ ...goal, parentId, focused: goal.focused && (await countFocused()) < MAX_FOCUSED })
        await db.goalAdvances.bulkPut(advances)
        await linkAgain()
        await restoreEvents(events)
      })
  })
}

/* ---------- Writing advances ---------- */

export type AdvanceFields = Pick<GoalAdvance, 'text' | 'amount' | 'day'>

function cleanAdvance({ text, amount, day }: AdvanceFields): AdvanceFields {
  const trimmed = text.trim()
  if (!trimmed) throw new Error('An advance needs a text')
  if (!(amount > 0 && amount <= MAX_COUNT)) throw new Error(`Invalid amount: ${amount}`)
  if (!isDay(day) || day > today()) throw new Error(`Invalid day: ${day}`)
  return { text: trimmed, amount, day }
}

export function addAdvance(goalId: string, fields: AdvanceFields): Promise<GoalAdvance> {
  return db.transaction('rw', db.goals, db.goalAdvances, db.xpEvents, async () => {
    if (!(await db.goals.get(goalId))) throw new Error('Goal not found')
    const advance: GoalAdvance = { id: newId(), goalId, ...cleanAdvance(fields), createdAt: nowIso() }
    await db.goalAdvances.add(advance)
    await recordAction(ADVANCE_GOAL, advance.id)
    return advance
  })
}

export async function updateAdvance(id: string, fields: AdvanceFields): Promise<void> {
  await db.goalAdvances.update(id, cleanAdvance(fields))
}

/** Returns the undo, or null when it was already gone. */
export function deleteAdvance(id: string): Promise<(() => Promise<void>) | null> {
  return db.transaction('rw', db.goalAdvances, db.xpEvents, async () => {
    const advance = await db.goalAdvances.get(id)
    if (!advance) return null
    await db.goalAdvances.delete(id)
    const events = await removeRecordEvents(id)
    return () =>
      db.transaction('rw', db.goals, db.goalAdvances, db.xpEvents, async () => {
        // The goal may have been deleted since.
        if (!(await db.goals.get(advance.goalId))) return
        await db.goalAdvances.put(advance)
        await restoreEvents(events)
      })
  })
}
