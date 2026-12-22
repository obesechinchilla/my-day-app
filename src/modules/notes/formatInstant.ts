import { formatDay, toDay, toTime } from '@/shared/lib/dates'

/** "Hoje, 14:03" for today; only the day otherwise. */
export function formatInstant(iso: string, today: string): string {
  const date = new Date(iso)
  const day = toDay(date)
  return day === today ? `${formatDay(day, today)}, ${toTime(date)}` : formatDay(day, today)
}
