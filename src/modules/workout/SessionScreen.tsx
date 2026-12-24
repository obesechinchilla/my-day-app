import { useEffect, useState } from 'react'
import type { SessionExercise, WorkoutSession } from '@/shared/db'
import { formatDay } from '@/shared/lib/dates'
import { keepPlace } from '@/shared/lib/keepPlace'
import { navigate } from '@/shared/lib/router'
import { plural } from '@/shared/lib/text'
import { useLiveQuery } from '@/shared/lib/useLiveQuery'
import { useScreenOn } from '@/shared/lib/useScreenOn'
import { useToday } from '@/shared/lib/useToday'
import { Button, CheckIcon, PageHeader, PlusIcon, showToast, TrashIcon } from '@/shared/ui'
import { bringBack, offerWaiting } from './bringBack'
import { countDone, countSets, deleteSession, finishWorkout, getScreenOn, reopenWorkout, setsBefore } from './data'
import { ExerciseCard } from './ExerciseCard'
import { ExerciseSheet } from './ExerciseSheet'
import { RestBar, useRest } from './RestBar'

/** A workout in progress, or a finished one to look at and correct. Every change is saved at once. */
export function SessionScreen({ session }: { session: WorkoutSession }) {
  const today = useToday()
  const previous = useLiveQuery(() => setsBefore(session.id), session.id)
  const [changing, setChanging] = useState<{ exercise?: SessionExercise } | null>(null)
  const rest = useRest(session.id)
  const inProgress = session.finishedAt === null
  useEffect(() => keepPlace(`/academia/treino/${session.id}`, inProgress), [session.id, inProgress])
  const screenOn = useLiveQuery(getScreenOn)
  useScreenOn(inProgress && screenOn === true)
  const day = formatDay(session.day, today)
  const status = !inProgress ? day : session.day === today ? 'Em andamento' : `Em andamento desde ${day.toLowerCase()}`

  /** Runs inside the tap. After the last set of the workout there is nothing to rest for. */
  function handleMarked(setId: string, done: boolean, restSeconds: number | null) {
    if (!inProgress) return
    if (!done) rest.cancelFrom(setId)
    else if (countDone(session) + 1 >= countSets(session)) rest.set(null)
    else if (rest.settings?.auto) rest.start(setId, restSeconds)
  }

  async function finish() {
    if (!(await finishWorkout(session.id))) {
      showToast('Marque pelo menos uma série para concluir')
      return
    }
    rest.set(null)
    // The screen changes before this one learns that the workout is over.
    keepPlace(`/academia/treino/${session.id}`, false)
    const [done, total] = [countDone(session), countSets(session)]
    // Sets that were typed but not marked don't count: say it while it is easy to undo.
    const text = done < total ? `Treino concluído, ${done} de ${plural(total, 'série marcada', 'séries marcadas')}` : 'Treino concluído'
    offerWaiting()
    showToast(text, { undo: () => bringBack(session.id, () => reopenWorkout(session.id)) })
    navigate('/academia', { replace: true })
  }

  async function remove() {
    if (inProgress) rest.set(null)
    navigate('/academia', { replace: true })
    const undo = await deleteSession(session.id)
    if (!undo) return
    if (inProgress) offerWaiting()
    showToast(inProgress ? 'Treino descartado' : 'Treino excluído', { undo: () => bringBack(session.id, undo, inProgress) })
  }

  return (
    <>
      <PageHeader title={session.planName} back="/academia" />
      <p className="text-muted -mt-2 mb-4">
        <span className="inline-block first-letter:uppercase">{status}</span>, {countDone(session)} de{' '}
        {plural(countSets(session), 'série feita', 'séries feitas')}
      </p>
      {inProgress && <RestBar rest={rest} />}
      {/* The scroll margin keeps a focused field clear of the bar. */}
      <ul className="grid gap-3 md:grid-cols-2 md:items-start [&_:is(a,button,input)]:scroll-mt-28">
        {session.exercises.map((exercise) => (
          <ExerciseCard
            key={exercise.exerciseId}
            sessionId={session.id}
            exercise={exercise}
            previous={previous?.get(exercise.exerciseId)}
            onMarked={handleMarked}
            onSwap={inProgress ? () => setChanging({ exercise }) : undefined}
            rest={
              inProgress && rest.settings
                ? { seconds: exercise.restSeconds ?? rest.settings.seconds, start: () => rest.start(undefined, exercise.restSeconds) }
                : undefined
            }
          />
        ))}
      </ul>
      {inProgress && (
        <Button variant="secondary" icon={PlusIcon} aria-haspopup="dialog" className="mt-3 w-full md:w-auto" onClick={() => setChanging({})}>
          Adicionar exercício
        </Button>
      )}
      <div className="mt-6 grid gap-2 md:max-w-sm">
        {inProgress && (
          <Button icon={CheckIcon} className="min-h-14 text-lg" onClick={finish}>
            Concluir treino
          </Button>
        )}
        <Button variant={inProgress ? 'ghost' : 'danger'} icon={TrashIcon} onClick={remove}>
          {inProgress ? 'Descartar treino' : 'Excluir treino'}
        </Button>
      </div>
      {changing && inProgress && <ExerciseSheet session={session} exercise={changing.exercise} onClose={() => setChanging(null)} />}
    </>
  )
}
