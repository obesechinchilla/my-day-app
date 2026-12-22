import { useState } from 'react'
import type { WorkoutPlan, WorkoutSession } from '@/shared/db'
import { formatDay } from '@/shared/lib/dates'
import { Link, navigate } from '@/shared/lib/router'
import { plural } from '@/shared/lib/text'
import { useLiveQuery } from '@/shared/lib/useLiveQuery'
import { useToday } from '@/shared/lib/useToday'
import { Button, ChevronRightIcon, EmptyState, PageHeader, PencilIcon, PlusIcon, showToast, TONES } from '@/shared/ui'
import { countDone, countSets, listPlans, listSessions, startWorkout } from './data'

const HISTORY_PAGE = 10

export function HomeScreen() {
  const plans = useLiveQuery(listPlans)
  const sessions = useLiveQuery(listSessions)
  if (!plans || !sessions) return <PageHeader title="Academia" />

  const active = sessions.find((s) => s.finishedAt === null)
  const finished = sessions.filter((s) => s.finishedAt !== null)

  return (
    <>
      <PageHeader title="Academia" />
      {active && <ContinueCard session={active} />}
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
        <>
          <Link
            to="/academia/historico"
            className="bg-surface rounded-card mt-8 flex min-h-14 items-center gap-3 px-4 py-2 font-semibold"
          >
            <span className="min-w-0 flex-1">Evolução das cargas</span>
            <ChevronRightIcon size={18} />
          </Link>
          <History sessions={finished} />
        </>
      )}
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
    if (!started.isNew) showToast('Este treino já estava em andamento')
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

function History({ sessions }: { sessions: WorkoutSession[] }) {
  const today = useToday()
  const [limit, setLimit] = useState(HISTORY_PAGE)
  return (
    <section aria-labelledby="workout-history" className="mt-8">
      <h2 id="workout-history" className="mb-3 text-xl font-bold">
        Treinos recentes
      </h2>
      <ul className="bg-surface rounded-card divide-line divide-y">
        {sessions.slice(0, limit).map((s) => (
          <li key={s.id}>
            <Link to={`/academia/treino/${s.id}`} className="flex min-h-16 items-center gap-3 px-4 py-2">
              <span className="min-w-0 flex-1">
                <span className="block font-semibold break-words">{s.planName}</span>
                <span className="text-muted block text-sm">
                  <span className="inline-block first-letter:uppercase">{formatDay(s.day, today)}</span>
                </span>
              </span>
              <span className={`shrink-0 text-sm font-semibold ${TONES.workout.strongText}`}>
                {plural(countDone(s), 'série', 'séries')}
              </span>
              <ChevronRightIcon size={18} />
            </Link>
          </li>
        ))}
      </ul>
      {sessions.length > limit && (
        <Button variant="ghost" className="mt-2 w-full" onClick={() => setLimit(limit + HISTORY_PAGE)}>
          Ver mais
        </Button>
      )}
    </section>
  )
}
