import { useState } from 'react'
import { dayToDate, formatDay, type Day } from '@/shared/lib/dates'
import { Link } from '@/shared/lib/router'
import { formatNumber } from '@/shared/lib/text'
import { useLiveQuery } from '@/shared/lib/useLiveQuery'
import { useToday } from '@/shared/lib/useToday'
import { Button, ChevronRightIcon, EmptyState, PageHeader } from '@/shared/ui'
import { exerciseHistory, formatSets, listTrainedExercises } from './data'

const PAGE = 20

/** "3 de mar.", with the year when it is not this one. */
const formatDate = (day: Day, today: Day) =>
  dayToDate(day).toLocaleDateString('pt-BR', {
    day: 'numeric',
    month: 'short',
    ...(day.slice(0, 4) === today.slice(0, 4) ? {} : { year: 'numeric' }),
  })

/** Every exercise that has history. */
export function TrainedExercises() {
  const exercises = useLiveQuery(listTrainedExercises)
  return (
    <>
      <PageHeader title="Evolução das cargas" back="/academia" />
      {exercises?.length === 0 && (
        <EmptyState title="Nenhum exercício por aqui ainda">Os exercícios aparecem depois do primeiro treino concluído.</EmptyState>
      )}
      {exercises && exercises.length > 0 && (
        <ul className="bg-surface rounded-card divide-line divide-y">
          {exercises.map(({ exerciseId, name, lastSets }) => (
            <li key={exerciseId}>
              <Link to={`/academia/historico/${exerciseId}`} className="flex min-h-16 items-center gap-3 px-4 py-2">
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold break-words">{name}</span>
                  <span className="text-muted block text-sm">Última vez: {formatSets(lastSets)}</span>
                </span>
                <ChevronRightIcon size={18} />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  )
}

/** Past sets of one exercise. With `sessionId`, going back returns to that workout. */
export function ExerciseHistory({ exerciseId, sessionId }: { exerciseId: string; sessionId?: string }) {
  const today = useToday()
  const history = useLiveQuery(() => exerciseHistory(exerciseId), exerciseId)
  const [limit, setLimit] = useState(PAGE)
  const back = sessionId ? `/academia/treino/${sessionId}` : '/academia/historico'
  if (!history) return <PageHeader title="Histórico" back={back} />

  const { name, entries, best } = history
  const showPlan = new Set(entries.map((e) => e.planName)).size > 1
  return (
    <>
      <PageHeader title={name ?? 'Histórico'} back={back} />
      {best && (
        <p className="mb-4 font-medium">
          Maior carga: {formatNumber(best.load)} kg, em {formatDate(best.day, today)}
        </p>
      )}
      {entries.length === 0 ? (
        <EmptyState title="Nenhum registro ainda">As séries feitas aparecem aqui quando o treino é concluído.</EmptyState>
      ) : (
        <ul className="bg-surface rounded-card divide-line divide-y">
          {entries.slice(0, limit).map((entry) => (
            <li key={entry.sessionId} className="px-4 py-3">
              <p className="text-muted text-sm break-words">
                <span className="inline-block first-letter:uppercase">{formatDay(entry.day, today)}</span>
                {showPlan && `, ${entry.planName}`}
              </p>
              <p className="font-semibold break-words">{formatSets(entry.sets)}</p>
            </li>
          ))}
        </ul>
      )}
      {entries.length > limit && (
        <Button variant="ghost" className="mt-2 w-full" onClick={() => setLimit(limit + PAGE)}>
          Ver mais
        </Button>
      )}
    </>
  )
}
