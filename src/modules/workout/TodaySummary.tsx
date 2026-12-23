import { formatDay } from '@/shared/lib/dates'
import { plural } from '@/shared/lib/text'
import { useLiveQuery } from '@/shared/lib/useLiveQuery'
import { useToday } from '@/shared/lib/useToday'
import { TONES } from '@/shared/ui'
import { describeActivity, latestActivity, thisWeek, typeOf } from './activities'
import { countDone, countSets, listLatestSessions } from './data'

export function TodaySummary() {
  const today = useToday()
  const week = useLiveQuery(() => thisWeek(today), today)
  return (
    <>
      <LatestWorkout />
      {week && <p className="text-workout-ink mt-2 text-sm font-semibold">{week}</p>}
    </>
  )
}

function LatestWorkout() {
  const today = useToday()
  const sessions = useLiveQuery(listLatestSessions)
  const activity = useLiveQuery(latestActivity)
  if (!sessions || activity === undefined) return null

  const active = sessions.find((s) => s.finishedAt === null)
  const session = active ?? sessions.find((s) => s.finishedAt !== null)
  const isActivityLast =
    activity && !active && (!session || activity.day > session.day || (activity.day === session.day && activity.createdAt > session.startedAt))
  if (isActivityLast) {
    const isToday = activity.day === today
    const detail = [!isToday && formatDay(activity.day, today), describeActivity(activity)].filter(Boolean).join(', ')
    return (
      <div className={TONES.workout.ink}>
        <p className="text-sm font-medium">{isToday ? 'Feito hoje' : 'Último treino'}</p>
        <p className="text-lg leading-tight font-bold">{typeOf(activity.kind).name}</p>
        {detail && <p className="mt-1 text-sm first-letter:uppercase">{detail}</p>}
      </div>
    )
  }
  if (!session) return <p className={TONES.workout.ink}>Seus treinos aparecem aqui</p>

  const isToday = session.day === today
  const label = active ? 'Em andamento' : isToday ? 'Feito hoje' : 'Último treino'
  const detail = active
    ? `${countDone(session)} de ${plural(countSets(session), 'série', 'séries')}`
    : isToday
      ? plural(countDone(session), 'série', 'séries')
      : formatDay(session.day, today)
  return (
    <div className={TONES.workout.ink}>
      <p className="text-sm font-medium">{label}</p>
      <p className="line-clamp-2 text-lg leading-tight font-bold break-words">{session.planName}</p>
      <p className="mt-1 text-sm first-letter:uppercase">{detail}</p>
    </div>
  )
}
