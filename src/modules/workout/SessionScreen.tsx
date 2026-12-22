import { useEffect, useState } from 'react'
import type { SessionExercise, SessionSet, WorkoutSession } from '@/shared/db'
import { formatDay } from '@/shared/lib/dates'
import { keepPlace } from '@/shared/lib/keepPlace'
import { Link, navigate } from '@/shared/lib/router'
import { plural } from '@/shared/lib/text'
import { useLiveQuery } from '@/shared/lib/useLiveQuery'
import { useToday } from '@/shared/lib/useToday'
import { Button, CheckIcon, MinusIcon, PageHeader, PlusIcon, showFailedSave, showToast, TextField, TrashIcon } from '@/shared/ui'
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

/** Undo of a discarded workout, refused because of the one in progress. That may take longer than a message stays. */
let waiting: (() => Promise<void>) | null = null

/** Runs an undo that brings a workout back, then opens it. When refused, the undo stays at hand. */
async function bringBack(id: string, undo: () => Promise<boolean>, isDiscarded = false) {
  const retry = () => bringBack(id, undo, isDiscarded)
  if (await undo()) {
    if (isDiscarded) waiting = null
    navigate(`/academia/treino/${id}`)
    return
  }
  if (isDiscarded) waiting = retry
  showToast('Conclua primeiro o treino em andamento', { undo: retry })
}

/** Offers the refused undo again, now that no workout is in progress. Goes before the message of what just ended. */
function offerWaiting() {
  if (waiting) showToast('Treino descartado antes', { undo: waiting })
  waiting = null
}

const KEEP_ONE_DONE = 'O treino precisa de uma série feita. Para apagá-lo, use Excluir treino.'

/** A workout in progress, or a finished one to look at and correct. Every change is saved at once. */
export function SessionScreen({ session }: { session: WorkoutSession }) {
  const today = useToday()
  const previous = useLiveQuery(
    () => previousSets(session.exercises.map((e) => ({ id: e.exerciseId, name: e.name })), session.startedAt),
    session.id,
  )
  const rest = useRest(session.id)
  const inProgress = session.finishedAt === null
  useEffect(() => keepPlace(`/academia/treino/${session.id}`, inProgress), [session.id, inProgress])
  const status = inProgress ? 'Em andamento' : formatDay(session.day, today)

  /** Runs inside the tap. After the last set of the workout there is nothing to rest for. */
  function handleMarked(setId: string, done: boolean) {
    if (!inProgress) return
    if (!done) rest.cancelFrom(setId)
    else if (countDone(session) + 1 >= countSets(session)) rest.set(null)
    else if (rest.settings?.auto) rest.start(setId)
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

/** Load of each set before it was changed, until it goes on to the next sets. Outside the screen: people come and go during a workout. */
const loadsBefore = new Map<string, number | null>()

interface ExerciseCardProps {
  sessionId: string
  exercise: SessionExercise
  previous?: SessionSet[]
  onMarked: (setId: string, done: boolean) => void
}

const ROW = 'grid grid-cols-[20px_minmax(0,1fr)_minmax(0,1fr)_56px] items-center gap-2'

function ExerciseCard({ sessionId, exercise, previous, onMarked }: ExerciseCardProps) {
  const { exerciseId, name, sets } = exercise

  async function removeSet() {
    const undo = await removeLastSet(sessionId, exerciseId)
    if (undo) showToast('Série removida', { undo })
    else showToast(KEEP_ONE_DONE)
  }

  async function change(index: number, patch: Partial<SessionSet>) {
    if (patch.done !== undefined) onMarked(`${exerciseId}:${index}`, patch.done)
    const key = `${sessionId}:${exerciseId}:${index}`
    if (patch.load !== undefined && !loadsBefore.has(key)) loadsBefore.set(key, sets[index]?.load ?? null)
    const loadBefore = patch.done ? loadsBefore.get(key) : undefined
    if (!(await updateSet(sessionId, exerciseId, index, patch, loadBefore))) showToast(KEEP_ONE_DONE)
    if (patch.done) loadsBefore.delete(key)
  }

  /** The load of a set already done was typed or corrected. Only now, since half a number is saved too. */
  async function carryLoad(index: number) {
    const key = `${sessionId}:${exerciseId}:${index}`
    if (!sets[index]?.done || !loadsBefore.has(key)) return
    await updateSet(sessionId, exerciseId, index, {}, loadsBefore.get(key))
    loadsBefore.delete(key)
  }

  return (
    <li className="bg-surface rounded-card p-3">
      <div className="flex flex-wrap items-start gap-x-3">
        <h2 className="min-w-0 grow basis-32 py-2 text-lg font-bold break-words">{name}</h2>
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
        <span className="truncate">Repetições</span>
        <span>Feita</span>
      </div>
      <ol className="grid gap-2">
        {sets.map((set, index) => (
          <SetRow
            key={index}
            set={set}
            number={index + 1}
            exerciseName={name}
            onChange={(patch) => change(index, patch)}
            onLoadLeft={() => void carryLoad(index)}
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
  onChange: (patch: Partial<SessionSet>) => Promise<void>
  onLoadLeft: () => void
}

function SetRow({ set, number, exerciseName, onChange, onLoadLeft }: SetRowProps) {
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
        onLeave={onLoadLeft}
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
  onChange: (value: number | null) => Promise<void>
  onLeave?: () => void
}

/** Shows the text as typed, saving each valid value, until the field is left and the value is saved. Then shows what is saved. */
function NumberField({ label, inputMode, value, parse, onChange, onLeave }: NumberFieldProps) {
  const [typed, setTyped] = useState<string | null>(null)
  const [isFocused, setIsFocused] = useState(false)
  /** The last save failed: what was typed is not in the workout, so it must not look like it is. */
  const [hasFailed, setHasFailed] = useState(false)
  if (!isFocused && typed !== null && (hasFailed || parse(typed) === value)) setTyped(null)
  const text = typed ?? toInput(value)
  return (
    <TextField
      label={label}
      hideLabel
      inputMode={inputMode}
      enterKeyHint="done"
      value={text}
      aria-invalid={parse(text) === undefined || undefined}
      onFocus={() => setIsFocused(true)}
      onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
      onBlur={() => {
        setIsFocused(false)
        if (parse(text) === undefined) {
          setTyped(null)
          // Not below the field: the row would grow and move the button about to be tapped.
          showToast(value === null ? 'Número inválido' : `Número inválido. Ficou ${toInput(value)}.`)
        }
        onLeave?.()
      }}
      onChange={(e) => {
        setTyped(e.target.value)
        const next = parse(e.target.value)
        setHasFailed(false)
        if (next === undefined) return
        onChange(next).catch(() => {
          setHasFailed(true)
          showFailedSave()
        })
      }}
    />
  )
}
