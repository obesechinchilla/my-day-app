import { addDays, weekStart, type Day } from '@/shared/lib/dates'
import type { XpEvent } from '@/shared/db'
import type { Achievement, Metric } from './types'

/** Pure rules: everything is derived from the event history. */

export interface Progress {
  totalXp: number
  xpToday: number
  xpByModule: Record<string, number>
  level: number
  /** XP already earned inside the current level. */
  levelXp: number
  /** XP the current level needs in total. */
  levelSize: number
  streak: number
  longestStreak: number
  /** True when today already counts for the streak. */
  activeToday: boolean
  /** True when this week's day off is still available. */
  dayOffAvailable: boolean
  activeDays: Day[]
  /** XP actually given by each event, after daily limits. */
  xpByEvent: Map<string, number>
  actionCount: Record<string, number>
  activeDaysByModule: Record<string, number>
}

/** Total XP needed to reach a level: 0, 100, 300, 600, 1000... */
export const xpForLevel = (level: number) => 50 * (level - 1) * level

export function levelForXp(xp: number): number {
  let level = 1
  while (xpForLevel(level + 1) <= xp) level++
  return level
}

/** Applies each action's daily limit in the order the events happened. */
export function awardXp(events: XpEvent[]): Map<string, number> {
  const used = new Map<string, number>()
  const awarded = new Map<string, number>()
  const order = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0)
  const ordered = [...events].sort((a, b) => order(a.at, b.at) || order(a.id, b.id))
  for (const event of ordered) {
    const key = `${event.day}|${event.action}`
    const count = used.get(key) ?? 0
    awarded.set(event.id, count < event.dailyLimit ? event.xp : 0)
    used.set(key, count + 1)
  }
  return awarded
}

/** Days off allowed in each week (Monday to Sunday) without breaking the streak. */
const DAYS_OFF_PER_WEEK = 1

/**
 * A streak is a run of days where no week has more than one missed day.
 * Only active days are counted. Today is never a missed day: it isn't over yet.
 */
export function computeStreak(days: Iterable<Day>, today: Day) {
  const active = new Set([...days].filter((d) => d <= today))
  const sorted = [...active].sort()
  let current = 0
  let longest = 0
  const first = sorted[0]
  let start = first
  if (first && start) {
    const misses = new Map<string, number>()
    for (let day = first; day <= today; day = addDays(day, 1)) {
      if (active.has(day)) {
        current++
        longest = Math.max(longest, current)
        continue
      }
      if (day === today) break
      const week = weekStart(day)
      misses.set(week, (misses.get(week) ?? 0) + 1)
      // Too many missed days this week: move the start just past the earliest one.
      while (misses.get(week)! > DAYS_OFF_PER_WEEK) {
        if (active.has(start)) current--
        else misses.set(weekStart(start), misses.get(weekStart(start))! - 1)
        start = addDays(start, 1)
      }
    }
  }
  const week = weekStart(today)
  /** Days missed before the current streak began do not count against it. */
  const began = sorted.find((day) => day >= start!)
  let missedThisWeek = 0
  for (let day = week; day < today; day = addDays(day, 1)) {
    if (began && day > began && !active.has(day)) missedThisWeek++
  }
  return { current, longest, dayOffAvailable: missedThisWeek < DAYS_OFF_PER_WEEK }
}

export function computeProgress(events: XpEvent[], today: Day): Progress {
  const xpByEvent = awardXp(events)
  const xpByModule: Record<string, number> = {}
  const actionCount: Record<string, number> = {}
  const daysByModule: Record<string, Set<Day>> = {}
  const days = new Set<Day>()
  let totalXp = 0
  let xpToday = 0

  for (const event of events) {
    const xp = xpByEvent.get(event.id) ?? 0
    totalXp += xp
    if (event.day === today) xpToday += xp
    xpByModule[event.moduleId] = (xpByModule[event.moduleId] ?? 0) + xp
    actionCount[event.action] = (actionCount[event.action] ?? 0) + 1
    ;(daysByModule[event.moduleId] ??= new Set()).add(event.day)
    if (xp > 0) days.add(event.day)
  }

  const level = levelForXp(totalXp)
  const streak = computeStreak(days, today)
  return {
    totalXp,
    xpToday,
    xpByModule,
    level,
    levelXp: totalXp - xpForLevel(level),
    levelSize: xpForLevel(level + 1) - xpForLevel(level),
    streak: streak.current,
    longestStreak: streak.longest,
    dayOffAvailable: streak.dayOffAvailable,
    activeToday: days.has(today),
    activeDays: [...days].sort(),
    xpByEvent,
    actionCount,
    activeDaysByModule: Object.fromEntries(Object.entries(daysByModule).map(([k, v]) => [k, v.size])),
  }
}

/** For each module, which days of the week of `today`, from Monday, have something registered. */
export function weekByModule(events: XpEvent[], today: Day): Record<string, boolean[]> {
  const start = weekStart(today)
  const days = Array.from({ length: 7 }, (_, i) => addDays(start, i))
  const weeks: Record<string, boolean[]> = {}
  for (const { day, moduleId } of events) {
    const index = days.indexOf(day)
    if (index >= 0) (weeks[moduleId] ??= days.map(() => false))[index] = true
  }
  return weeks
}

export function metricValue(metric: Metric, progress: Progress): number {
  switch (metric.type) {
    case 'actionCount':
      return progress.actionCount[metric.action] ?? 0
    case 'activeDays':
      return metric.moduleId ? (progress.activeDaysByModule[metric.moduleId] ?? 0) : progress.activeDays.length
    case 'longestStreak':
      return progress.longestStreak
    case 'level':
      return progress.level
    case 'modulesUsed':
      return Object.keys(progress.activeDaysByModule).length
  }
}

export interface AchievementStatus extends Achievement {
  value: number
  unlocked: boolean
}

/** The most advanced first and, among equals, the shortest. */
export function closestFirst(items: AchievementStatus[]): AchievementStatus[] {
  // Everybody starts at level 1: it is not an advance.
  const done = ({ metric, value, target }: AchievementStatus) => (metric.type === 'level' ? (value - 1) / (target - 1) : value / target)
  return [...items].sort((a, b) => done(b) - done(a) || a.target - b.target)
}

export function achievementStatus(achievements: Achievement[], progress: Progress): AchievementStatus[] {
  return achievements.map((a) => {
    const value = Math.min(metricValue(a.metric, progress), a.target)
    return { ...a, value, unlocked: value >= a.target }
  })
}
