import { useState } from 'react'
import type { Activity, ActivityKind, WorkoutPlan, WorkoutSession } from '@/shared/db'
import { formatDay, type Day } from '@/shared/lib/dates'
import { Link, navigate } from '@/shared/lib/router'
import { plural } from '@/shared/lib/text'
import { useLiveQuery } from '@/shared/lib/useLiveQuery'
import { useToday } from '@/shared/lib/useToday'
import { Button, ChevronRightIcon, EmptyState, PageHeader, PencilIcon, PlusIcon, showToast, TONES } from '@/shared/ui'
import { ACTIVITY_TYPES, describeActivity, listActivities, typeOf, weekText } from './activities'
import { ActivitySheet } from './ActivitySheet'
import { countDone, countSets, listPlans, listSessions, startWorkout } from './data'

const HISTORY_PAGE = 10

export function HomeScreen() {
  const plans = useLiveQuery(listPlans)
  const sessions = useLiveQuery(listSessions)
  const activities = useLiveQuery(listActivities)
  const [sheet, setSheet] = useState<{ kind: ActivityKind; activity?: Activity } | null>(null)
  if (!plans || !sessions || !activities) return <PageHeader title="Treino" />

  const active = sessions.find((s) => s.finishedAt === null)
  const finished = sessions.filter((s) => s.finishedAt !== null)

  return (
    <>
      <PageHeader title="Treino" />
      {active && <ContinueCard session={active} />}
      <section aria-labelledby="workout-others" className="mb-6">
        <h2 id="workout-others" className="mb-3 text-xl font-bold">
          Registrar
        </h2>
        <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,8.5rem),1fr))] gap-2">
          {ACTIVITY_TYPES.map(({ kind, name }) => (
            <Button key={kind} variant="secondary" icon={PlusIcon} className="px-3!" onClick={() => setSheet({ kind })}>
              {name}
            </Button>
          ))}
        </div>
      </section>
      <section aria-labelledby="workout-plans">
        <h2 id="workout-plans" className="mb-3 text-xl font-bold">
          Fichas
        </h2>
        {plans.length === 0 ? (
          <EmptyState title="Monte sua primeira ficha">
            Liste os exercícios uma vez. Depois, é só tocar em Começar e marcar as séries.
          </EmptyState>
        ) : (
          <ul className="grid gap-3 md:grid-cols-2">
            {plans.map((plan) => (
              <PlanCard key={plan.id} plan={plan} last={finished.find((s) => s.planId === plan.id)} />
            ))}
          </ul>
        )}
        <Button
          variant={plans.length === 0 ? 'primary' : 'secondary'}
          icon={PlusIcon}
          className="mt-3 w-full md:w-auto"
          onClick={() => navigate('/academia/ficha/nova')}
        >
          Nova ficha
        </Button>
      </section>
      {finished.length > 0 && (
        <Link
          to="/academia/historico"
          className="bg-surface rounded-card mt-8 flex min-h-14 items-center gap-3 px-4 py-2 font-semibold"
        >
          <span className="min-w-0 flex-1">Evolução das cargas</span>
          <ChevronRightIcon size={18} />
        </Link>
      )}
      {finished.length + activities.length > 0 && (
        <History sessions={finished} activities={activities} onEdit={(activity) => setSheet({ kind: activity.kind, activity })} />
      )}
      {sheet && <ActivitySheet {...sheet} onClose={() => setSheet(null)} />}
    </>
  )
}

function ContinueCard({ session }: { session: WorkoutSession }) {
  return (
    <Link
      to={`/academia/treino/${session.id}`}
      className="bg-workout-strong text-on-strong rounded-card mb-6 flex items-center gap-3 p-4"
    >
      <span className="min-w-0 flex-1">
        <span className="block text-xl font-bold">Continuar treino</span>
        <span className="block break-words">
          {session.planName}, {countDone(session)} de {plural(countSets(session), 'série', 'séries')}
        </span>
      </span>
      <ChevronRightIcon />
    </Link>
  )
}

function PlanCard({ plan, last }: { plan: WorkoutPlan; last?: WorkoutSession }) {
  const today = useToday()

  async function start() {
    const started = await startWorkout(plan.id)
    if (!started) return
    const { planId, planName } = started.session
    if (!started.isNew) showToast(planId === plan.id ? 'Este treino já estava em andamento' : `${planName} ainda está em andamento. Conclua ou descarte antes.`)
    navigate(`/academia/treino/${started.session.id}`)
  }

  return (
    <li className="bg-surface rounded-card flex flex-col p-4">
      <div className="mb-3 flex flex-1 items-start gap-2">
        <div className="min-w-0 flex-1">
          <h3 className="text-lg font-bold break-words">{plan.name}</h3>
          <p className="text-muted">
            {plural(plan.exercises.length, 'exercício', 'exercícios')}
            {last && <span className="block">Último treino: {formatDay(last.day, today).toLowerCase()}</span>}
          </p>
        </div>
        <Link
          to={`/academia/ficha/${plan.id}`}
          aria-label={`Editar ${plan.name}`}
          className="-mt-2 -mr-2 grid size-11 shrink-0 place-items-center rounded-full"
        >
          <PencilIcon size={22} />
        </Link>
      </div>
      <Button className="min-h-14 w-full text-lg" aria-label={`Começar ${plan.name}`} onClick={start}>
        Começar
      </Button>
    </li>
  )
}

type Entry = { day: Day; at: string } & ({ session: WorkoutSession } | { activity: Activity })

interface HistoryProps {
  sessions: WorkoutSession[]
  activities: Activity[]
  onEdit: (activity: Activity) => void
}

/** Workouts of every kind, latest first. */
function History({ sessions, activities, onEdit }: HistoryProps) {
  const today = useToday()
  const [limit, setLimit] = useState(HISTORY_PAGE)
  const entries: Entry[] = [
    ...sessions.map((session) => ({ day: session.day, at: session.startedAt, session })),
    ...activities.map((activity) => ({ day: activity.day, at: activity.createdAt, activity })),
  ].sort((a, b) => b.day.localeCompare(a.day) || b.at.localeCompare(a.at))
  const week = weekText(sessions, activities, today)
  const row = 'flex min-h-16 w-full items-center gap-3 px-4 py-2 text-left'
  const date = (day: Day) => <span className="inline-block first-letter:uppercase">{formatDay(day, today)}</span>
  return (
    <section aria-labelledby="workout-history" className="mt-8">
      <h2 id="workout-history" className="mb-3 text-xl font-bold">
        Treinos recentes
      </h2>
      {week && <p className="text-muted -mt-2 mb-3">{week}</p>}
      <ul className="bg-surface rounded-card divide-line divide-y">
        {entries.slice(0, limit).map((entry) =>
          'session' in entry ? (
            <li key={entry.session.id}>
              <Link to={`/academia/treino/${entry.session.id}`} className={row}>
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold break-words">{entry.session.planName}</span>
                  <span className="text-muted block text-sm">{date(entry.day)}</span>
                </span>
                <span className={`shrink-0 text-sm font-semibold ${TONES.workout.strongText}`}>
                  {plural(countDone(entry.session), 'série', 'séries')}
                </span>
                <ChevronRightIcon size={18} />
              </Link>
            </li>
          ) : (
            <li key={entry.activity.id}>
              <button type="button" aria-haspopup="dialog" className={row} onClick={() => onEdit(entry.activity)}>
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold">{typeOf(entry.activity.kind).name}</span>{' '}
                  <span className={`block text-sm font-semibold ${TONES.workout.strongText}`}>{describeActivity(entry.activity)}</span>{' '}
                  {entry.activity.notes && <span className="line-clamp-2 text-sm break-words">{entry.activity.notes}</span>}{' '}
                  <span className="text-muted block text-sm">{date(entry.day)}</span>
                </span>
                <ChevronRightIcon size={18} />
              </button>
            </li>
          ),
        )}
      </ul>
      {entries.length > limit && (
        <Button variant="ghost" className="mt-2 w-full" onClick={() => setLimit(limit + HISTORY_PAGE)}>
          Ver mais
        </Button>
      )}
    </section>
  )
}
