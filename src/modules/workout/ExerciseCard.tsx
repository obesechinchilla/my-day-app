import type { SessionExercise, SessionSet } from '@/shared/db'
import { Link } from '@/shared/lib/router'
import { Button, ClockIcon, IconButton, MinusIcon, MoreIcon, PlusIcon, showToast } from '@/shared/ui'
import { addSet, formatSets, removeLastSet, updateSet } from './data'
import { formatClock } from './rest'
import { SET_COLUMNS } from './setColumns'
import { SetRow } from './SetRow'

const KEEP_ONE_DONE = 'O treino precisa de uma série feita. Para apagá-lo, use Excluir treino.'

/** Load of each set before it was changed, until it goes on to the next sets. Outside the screen: people come and go during a workout. */
const loadsBefore = new Map<string, number | null>()

interface ExerciseCardProps {
  sessionId: string
  exercise: SessionExercise
  previous?: SessionSet[]
  onMarked: (setId: string, done: boolean, restSeconds: number | null) => void
  /** Opens the choice of another exercise; missing when the workout is over. */
  onSwap?: () => void
  /** Rest of this exercise, to start with a tap; missing when the workout is over. */
  rest?: { seconds: number; start: () => void }
}

export function ExerciseCard({ sessionId, exercise, previous, onMarked, onSwap, rest }: ExerciseCardProps) {
  const { exerciseId, name, sets } = exercise

  async function removeSet() {
    const undo = await removeLastSet(sessionId, exerciseId)
    if (undo) showToast('Série removida', { undo })
    else showToast(KEEP_ONE_DONE)
  }

  async function change(index: number, patch: Partial<SessionSet>) {
    if (patch.done !== undefined) onMarked(`${exerciseId}:${index}`, patch.done, exercise.restSeconds)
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
        {onSwap && <IconButton label={`Trocar ou tirar ${name}`} icon={MoreIcon} aria-haspopup="dialog" className="-mx-2" onClick={onSwap} />}
      </div>
      {previous && <p className="text-muted">Última vez: {formatSets(previous)}</p>}
      <div aria-hidden="true" className={`${SET_COLUMNS} text-muted mt-2 mb-1 text-center text-sm font-semibold`}>
        <span />
        <span>kg</span>
        <span>Reps</span>
        <span>RIR</span>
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
      <div className="mt-2 grid grid-cols-[repeat(auto-fit,minmax(5.75rem,1fr))] gap-1">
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
        {rest && (
          <Button
            variant="ghost"
            icon={ClockIcon}
            className="px-2 tabular-nums"
            aria-label={`Descansar ${formatClock(rest.seconds)} de ${name}`}
            onClick={rest.start}
          >
            {formatClock(rest.seconds)}
          </Button>
        )}
      </div>
    </li>
  )
}
