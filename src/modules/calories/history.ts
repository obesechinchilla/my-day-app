import { db } from '@/shared/db'
import { addDays, type Day } from '@/shared/lib/dates'

export interface DaySummary {
  day: Day
  /** Null when only water was registered. */
  kcal: number | null
  waterMl: number
}

export interface DayHistory {
  /** Newest first, only days with something registered: an empty day is not worth a line. */
  days: DaySummary[]
  /** Average of the complete days that have meals; today is still going on. Null with fewer than two. */
  averageKcal: number | null
  hasMore: boolean
}

/** The last `count` days up to `today`. */
export async function dayHistory(today: Day, count: number): Promise<DayHistory> {
  const from = addDays(today, 1 - count)
  return db.transaction('r', db.meals, db.water, async () => {
    const days = new Map<Day, DaySummary>()
    const at = (day: Day) => {
      const summary = days.get(day) ?? { day, kcal: null, waterMl: 0 }
      days.set(day, summary)
      return summary
    }
    await db.meals.where('day').between(from, today, true, true).each((meal) => {
      const summary = at(meal.day)
      summary.kcal = (summary.kcal ?? 0) + meal.kcal
    })
    await db.water.where('day').between(from, today, true, true).each((entry) => {
      at(entry.day).waterMl += entry.ml
    })
    const older = (await db.meals.where('day').below(from).count()) + (await db.water.where('day').below(from).count())
    const complete = [...days.values()].flatMap((d) => (d.day !== today && d.kcal !== null ? [d.kcal] : []))
    return {
      days: [...days.values()].sort((a, b) => b.day.localeCompare(a.day)),
      averageKcal: complete.length < 2 ? null : Math.round(complete.reduce((a, b) => a + b, 0) / complete.length),
      hasMore: older > 0,
    }
  })
}
