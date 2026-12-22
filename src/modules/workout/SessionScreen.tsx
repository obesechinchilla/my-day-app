import { useState } from 'react'
import type { SessionExercise, SessionSet, WorkoutSession } from '@/shared/db'
import { formatDay } from '@/shared/lib/dates'
import { Link, navigate } from '@/shared/lib/router'
import { plural } from '@/shared/lib/text'
import { useLiveQuery } from '@/shared/lib/useLiveQuery'
import { useToday } from '@/shared/lib/useToday'
import { Button, CheckIcon, MinusIcon, PageHeader, PlusIcon, showToast, TextField, TrashIcon } from '@/shared/ui'
import {
  addSet,
  countDone,
  countSets,
  deleteSession,
  finishWorkout,
  formatSets,
  parseLoad,
  parseReps,
  previousSets,
  removeLastSet,
  reopenWorkout,
  toInput,
  updateSet,
} from './data'
import { RestBar, useRest } from './RestBar'

/** Runs an undo that brings a workout back, then opens it. */
async function bringBack(id: string, undo: () => Promise<boolean>) {
  if (await undo()) navigate(`/academia/treino/${id}`)
  else showToast('Conclua primeiro o treino em andamento')
}

/** A workout in progress, or a finished one to look at and correct. Every change is saved at once. */
export function SessionScreen({ session }: { session: WorkoutSession }) {
  const today = useToday()
  const previous = useLiveQuery(
    () => previousSets(session.exercises.map((e) => e.exerciseId), session.startedAt),
    session.id,
  )
  const rest = useRest(session.id)
  const inProgress = session.finishedAt === null
  const status = inProgress ? 'Em andamento' : formatDay(session.day, today)

  /** Runs inside the tap. After the last set of the workout there is nothing to rest for. */
  function handleMarked() {
    if (!inProgress) return
    if (countDone(session) + 1 >= countSets(session)) rest.set(null)
    else if (rest.settings?.auto) rest.start()
  }

  async function finish() {
    if (!(await finishWorkout(session.id))) {
      showToast('Marque pelo menos uma série para concluir')
      return
    }
    showToast('Treino concluído', { undo: () => bringBack(session.id, () => reopenWorkout(session.id)) })
    navigate('/academia', { replace: true })
  }

  async function remove() {
    navigate('/academia', { replace: true })
    const undo = await deleteSession(session.id)
    showToast(inProgress ? 'Treino descartado' : 'Treino excluído', { undo: () => bringBack(session.id, undo) })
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
          />
        ))}
      </ul>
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
    </>
  )
}

interface ExerciseCardProps {
  sessionId: string
  exercise: SessionExercise
  previous?: SessionSet[]
  onMarked: () => void
}

const ROW = 'grid grid-cols-[1.25rem_1fr_1fr_3.5rem] items-center gap-2'

function ExerciseCard({ sessionId, exercise, previous, onMarked }: ExerciseCardProps) {
  const { exerciseId, name, sets } = exercise

  async function removeSet() {
    const undo = await removeLastSet(sessionId, exerciseId)
    showToast('Série removida', { undo })
  }

  return (
    <li className="bg-surface rounded-card p-3">
      <div className="flex items-start gap-3">
        <h2 className="min-w-0 flex-1 py-2 text-lg font-bold break-words">{name}</h2>
        <Link
          to={`/academia/historico/${exerciseId}/${sessionId}`}
          aria-label={`Ver histórico de ${name}`}
          className="inline-flex min-h-11 shrink-0 items-center text-sm font-semibold underline underline-offset-4"
        >
          Ver histórico
        </Link>
      </div>
      {previous && <p className="text-muted">Última vez: {formatSets(previous)}</p>}
      <div aria-hidden="true" className={`${ROW} text-muted mt-2 mb-1 text-center text-sm font-semibold`}>
        <span />
        <span>kg</span>
        <span>Repetições</span>
        <span>Feita</span>
      </div>
      <ol className="grid gap-2">
        {sets.map((set, index) => (
          <SetRow
            key={index}
            set={set}
            number={index + 1}
            exerciseName={name}
            onChange={(patch) => {
              if (patch.done) onMarked()
              void updateSet(sessionId, exerciseId, index, patch)
            }}
          />
        ))}
      </ol>
      <div className="mt-2 grid grid-cols-2 gap-2">
        <Button
          variant="ghost"
          icon={MinusIcon}
          className="px-2"
          aria-label={`Remover última série de ${name}`}
          disabled={sets.length <= 1}
          onClick={removeSet}
        >
          Série
        </Button>
        <Button
          variant="ghost"
          icon={PlusIcon}
          className="px-2"
          aria-label={`Adicionar série de ${name}`}
          onClick={() => addSet(sessionId, exerciseId)}
        >
          Série
        </Button>
      </div>
    </li>
  )
}

interface SetRowProps {
  set: SessionSet
  number: number
  exerciseName: string
  onChange: (patch: Partial<SessionSet>) => void
}

function SetRow({ set, number, exerciseName, onChange }: SetRowProps) {
  const description = `série ${number} de ${exerciseName}`
  return (
    <li className={ROW}>
      <span aria-hidden="true" className="text-muted text-center font-semibold tabular-nums">
        {number}
      </span>
      <NumberField
        label={`Carga em kg, ${description}`}
        inputMode="decimal"
        value={set.load}
        parse={parseLoad}
        onChange={(load) => onChange({ load })}
      />
      <NumberField
        label={`Repetições, ${description}`}
        inputMode="numeric"
        value={set.reps}
        parse={parseReps}
        onChange={(reps) => onChange({ reps })}
      />
      <button
        type="button"
        aria-pressed={set.done}
        aria-label={`Feita, ${description}`}
        onClick={() => onChange({ done: !set.done })}
        className={`grid h-12 w-14 place-items-center rounded-xl border transition-transform active:scale-95 ${
          set.done ? 'bg-workout-strong text-on-strong border-transparent' : 'border-control text-muted'
        }`}
      >
        <CheckIcon size={26} />
      </button>
    </li>
  )
}

interface NumberFieldProps {
  label: string
  inputMode: 'decimal' | 'numeric'
  value: number | null
  parse: (text: string) => number | null | undefined
  onChange: (value: number | null) => void
}

/** Keeps what is typed locally, so typing never waits for the database; saves each valid value. */
function NumberField({ label, inputMode, value, parse, onChange }: NumberFieldProps) {
  const [text, setText] = useState(() => toInput(value))
  return (
    <TextField
      label={label}
      hideLabel
      inputMode={inputMode}
      enterKeyHint="done"
      value={text}
      aria-invalid={parse(text) === undefined || undefined}
      onFocus={(e) => e.target.select()}
      onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
      onBlur={() => parse(text) === undefined && setText(toInput(value))}
      onChange={(e) => {
        setText(e.target.value)
        const next = parse(e.target.value)
        if (next !== undefined) onChange(next)
      }}
    />
  )
}
