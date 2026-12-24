import { useRef, useState, type FormEvent } from 'react'
import type { SessionExercise, WorkoutSession } from '@/shared/db'
import { normalize, plural } from '@/shared/lib/text'
import { useDraft } from '@/shared/lib/useDraft'
import { useLiveQuery } from '@/shared/lib/useLiveQuery'
import { Button, Sheet, showFailedSave, showToast, TextField, TrashIcon } from '@/shared/ui'
import { listKnownExercises } from './data'
import { EXERCISES, findExercises, suggestExercises } from './exercises'
import { addExercise, removeExercise, swapExercise } from './sessionExercises'

const SHOWN = 5

interface ExerciseSheetProps {
  session: WorkoutSession
  /** The one to change for another; without it, adds one to the workout. */
  exercise?: SessionExercise
  onClose: () => void
}

/** Changes the exercises of the workout under way, for when the gym does not follow the plan. */
export function ExerciseSheet({ session, exercise, onClose }: ExerciseSheetProps) {
  const [name, setName, clearName] = useDraft(`workout.exercise.${session.id}.${exercise?.exerciseId ?? 'new'}`, '')
  const [error, setError] = useState<string | null>(null)
  const busy = useRef(false)
  const known = useLiveQuery(listKnownExercises)
  const own = (known ?? []).map((e) => e.name)
  const inWorkout = new Set(session.exercises.map((e) => normalize(e.name)))
  const isFree = (option: string) => !inWorkout.has(normalize(option))
  // The ones of this workout are left out only here, so they don't take the places of others.
  const options = name.trim()
    ? findExercises(name, own, SHOWN + inWorkout.size).filter(isFree).slice(0, SHOWN)
    : suggestExercises(own.filter(isFree), exercise?.name).filter(isFree).slice(0, SHOWN)
  const done = exercise?.sets.filter((s) => s.done).length ?? 0

  /** A second tap before the panel closes must not change anything again. */
  async function once(action: () => Promise<boolean>) {
    if (busy.current) return
    busy.current = true
    try {
      if (!(await action())) return
      clearName('')
      onClose()
    } catch {
      showFailedSave()
    } finally {
      busy.current = false
    }
  }

  const choose = (chosen: string) =>
    once(async () => {
      // The same spelling as before, when it is one already known.
      const spelled = [...own, ...EXERCISES].find((e) => normalize(e) === normalize(chosen)) ?? chosen.trim()
      const changed = await (exercise ? swapExercise(session.id, exercise.exerciseId, spelled) : addExercise(session.id, spelled))
      if (changed === 'taken') {
        setError('Este exercício já está no treino.')
        return false
      }
      if (changed) {
        showToast(exercise ? `Trocado por ${spelled}` : `${spelled} entrou no treino`, {
          undo: async () => {
            if (!(await changed.undo())) showToast(`${spelled} já tem série feita e ficou no treino`)
          },
        })
      }
      return true
    })

  const remove = ({ exerciseId, name: removed }: SessionExercise) =>
    once(async () => {
      const undo = await removeExercise(session.id, exerciseId)
      if (undo) showToast(`${removed} saiu do treino`, { undo })
      return true
    })

  function submit(event: FormEvent) {
    event.preventDefault()
    if (name.trim()) void choose(name)
    else setError('Dê um nome ao exercício.')
  }

  return (
    <Sheet title={exercise ? `Trocar ${exercise.name}` : 'Adicionar exercício'} onClose={onClose}>
      <form onSubmit={submit} noValidate className="grid gap-3">
        <p className="text-muted text-sm">
          Vale só para este treino. A ficha continua igual.
          {done > 0 && ` ${done === 1 ? 'A série feita fica' : `As ${plural(done, 'série feita', 'séries feitas')} ficam`} em ${exercise?.name}, e o novo vem logo depois.`}
        </p>
        <TextField
          label={exercise ? 'Novo exercício' : 'Exercício'}
          placeholder="Ex.: Supino reto com halteres"
          enterKeyHint="done"
          value={name}
          error={error}
          onChange={(e) => {
            setName(e.target.value)
            setError(null)
          }}
        />
        {options.length > 0 && (
          <ul aria-label="Sugestões" className="grid gap-1">
            {options.map((option) => (
              <li key={option}>
                <button
                  type="button"
                  className="bg-surface flex min-h-12 w-full items-center rounded-xl px-3.5 py-2 text-left font-medium"
                  onClick={() => choose(option)}
                >
                  <span className="min-w-0 break-words">{option}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
        {/* A suggestion needs no other tap. */}
        {name.trim() !== '' && <Button type="submit">{exercise ? 'Trocar' : 'Adicionar'}</Button>}
        {exercise && session.exercises.length > 1 && (
          <Button variant="ghost" icon={TrashIcon} onClick={() => remove(exercise)}>
            Tirar do treino
          </Button>
        )}
      </form>
    </Sheet>
  )
}
