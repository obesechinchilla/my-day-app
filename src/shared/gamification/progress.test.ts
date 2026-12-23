import { describe, expect, it } from 'vitest'
import type { XpEvent } from '@/shared/db'
import { addDays } from '@/shared/lib/dates'
import { GENERAL_ACHIEVEMENTS } from './general'
import { achievementStatus, closestFirst, computeProgress, computeStreak, levelForXp, weekByModule, xpForLevel } from './progress'

let n = 0
const event = (over: Partial<XpEvent> = {}): XpEvent => {
  const recordId = `r${n++}`
  const day = over.day ?? '2026-12-22'
  return {
    id: `notes.create:${recordId}`, action: 'notes.create', moduleId: 'notes', recordId, day,
    at: `${day}T12:00:${String(n % 60).padStart(2, '0')}.000Z`, xp: 5, dailyLimit: 3, ...over,
  }
}

describe('levels', () => {
  it('needs 100, 300, 600 XP', () => {
    expect([1, 2, 3, 4].map(xpForLevel)).toEqual([0, 100, 300, 600])
    expect([0, 99, 100, 299, 300].map(levelForXp)).toEqual([1, 1, 2, 2, 3])
  })
})

describe('XP', () => {
  it('stops at the daily limit of each action and starts again the next day', () => {
    const p = computeProgress([...Array.from({ length: 5 }, () => event()), event({ day: '2026-12-21' })], '2026-12-22')
    expect(p.xpToday).toBe(15)
    expect(p.totalXp).toBe(20)
    expect(p.actionCount['notes.create']).toBe(6)
  })
  it('sums by module', () => {
    const p = computeProgress([event(), event({ action: 'workout.log', moduleId: 'workout', xp: 40 })], '2026-12-22')
    expect(p.xpByModule).toEqual({ notes: 5, workout: 40 })
    expect(p.totalXp).toBe(45)
  })
  it('gives the position inside the level', () => {
    const p = computeProgress([event({ xp: 130 })], '2026-12-22')
    expect([p.level, p.levelXp, p.levelSize]).toEqual([2, 30, 200])
  })
})

describe('streak', () => {
  // 2026-12-21 is a Monday.
  const days = (pattern: string, start = '2026-12-21') => [...pattern].flatMap((c, i) => (c === 'x' ? [addDays(start, i)] : []))
  const streak = (pattern: string, start?: string) =>
    computeStreak(days(pattern, start), addDays(start ?? '2026-12-21', pattern.length - 1))

  it('is zero without activity', () => expect(streak('.......')).toMatchObject({ current: 0, longest: 0 }))
  it('counts consecutive days', () => expect(streak('xxxxx').current).toBe(5))
  it('does not treat today as missed', () => expect(streak('xxx.').current).toBe(3))
  it('forgives one missed day a week, without counting it', () => expect(streak('xx.xxxx').current).toBe(6))
  it('forgives one in each week', () => expect(streak('xx.xxxxxxxx.xxx').current).toBe(13))
  it('breaks on the second missed day in one week', () => {
    expect(streak('xxxx..x').current).toBe(1)
    expect(streak('xxxx..x').longest).toBe(4)
  })
  it('keeps the longest run after a break', () => {
    const s = streak('xxxxxxx...x')
    expect(s.longest).toBe(7)
    expect(s.current).toBe(1)
  })
  it('ends after a long absence', () => expect(streak('xxxxxxx' + '.'.repeat(20))).toMatchObject({ current: 0, longest: 7 }))
  it('says whether the day off is still available', () => {
    expect(streak('xxx').dayOffAvailable).toBe(true)
    expect(streak('x.x').dayOffAvailable).toBe(false)
    // Starting over on Wednesday, after missing Monday and Tuesday.
    expect(streak('.....xx..x').dayOffAvailable).toBe(true)
    expect(streak('.....xx..x.x')).toMatchObject({ current: 2, dayOffAvailable: false })
  })
  it('matches a brute-force definition on random histories', () => {
    const week = (i: number) => Math.floor(i / 7)
    let seed = 7
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
    for (let run = 0; run < 150; run++) {
      const pattern = Array.from({ length: 24 }, () => (random() < 0.7 ? 'x' : '.')).join('')
      const last = pattern.length - 1
      const end = pattern[last] === 'x' ? last : last - 1
      // Best = most active days in a window ending at `e` with at most one miss per week.
      const best = (e: number) => {
        let count = 0
        const misses: Record<number, number> = {}
        for (let i = e; i >= 0; i--) {
          if (pattern[i] === 'x') count++
          else if ((misses[week(i)] = (misses[week(i)] ?? 0) + 1) > 1) break
        }
        return count
      }
      const result = streak(pattern)
      expect(result.current, pattern).toBe(best(end))
      expect(result.longest, pattern).toBe(Math.max(...Array.from(pattern, (_, i) => best(i))))
    }
  })
})

it('tells the days of this week with something registered, for each module', () => {
  // 2026-12-23 is a Wednesday.
  const events = [event({ day: '2026-12-21' }), event({ day: '2026-12-21' }), event({ day: '2026-12-20' }), event({ day: '2026-12-23', moduleId: 'sleep' })]
  const week = (...on: number[]) => Array.from({ length: 7 }, (_, i) => on.includes(i))
  expect(weekByModule(events, '2026-12-23')).toEqual({ notes: week(0), sleep: week(2) })
})

describe('achievements', () => {
  it('starts the suggestions with the easiest ones', () => {
    const first = (days: number) => closestFirst(achievementStatus(GENERAL_ACHIEVEMENTS, computeProgress(Array.from({ length: days }, (_, i) => event({ day: addDays('2026-12-20', i) })), '2026-12-22')).filter((a) => !a.unlocked))[0]!.id
    expect(first(0)).toBe('general.first-day')
    expect(first(2)).toBe('general.streak-3')
  })
  it('counts actions beyond the daily XP limit and caps the shown value', () => {
    const p = computeProgress(Array.from({ length: 5 }, () => event()), '2026-12-22')
    const base = { title: '', description: '', metric: { type: 'actionCount', action: 'notes.create' } as const }
    const [four, ten] = achievementStatus([{ ...base, id: 'a', target: 4 }, { ...base, id: 'b', target: 10 }], p)
    expect(four).toMatchObject({ unlocked: true, value: 4 })
    expect(ten).toMatchObject({ unlocked: false, value: 5 })
  })
})
