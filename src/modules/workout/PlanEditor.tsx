import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import type { WorkoutPlan } from '@/shared/db'
import { navigate } from '@/shared/lib/router'
import { useDraft } from '@/shared/lib/useDraft'
import { isTapOnNextRow } from '@/shared/lib/tapGuard'
import { useLiveQuery } from '@/shared/lib/useLiveQuery'
import { Button, ChevronLeftIcon, clearToasts, IconButton, PageHeader, PlusIcon, showToast, TextField, TrashIcon } from '@/shared/ui'
import {
  blankExercise,
  blankPlan,
  chooseExercise,
  deletePlan,
  listKnownExercises,
  savePlan,
  toDraft,
  type ExerciseDraft,
  type KnownExercise,
  type PlanDraft,
  type PlanErrors,
} from './data'
import { ExerciseNameField } from './ExerciseNameField'
import { isSameExercise } from './exercises'
import { formatClock, REST_DURATIONS } from './rest'

/** The return key puts the keyboard away. Saving would leave the screen with the plan half done. */
function closeKeyboard(event: KeyboardEvent) {
  if (event.key !== 'Enter' || !(event.target instanceof HTMLInputElement)) return
  event.preventDefault()
  event.target.blur()
}

/** What the person can see, to tell whether anything changed. */
const contentOf = (draft: PlanDraft) => JSON.stringify(draft, (key, value: unknown) => (key === 'picked' ? undefined : value))

/** Creates a plan, or edits `plan`. What is typed is kept as a draft until saved or discarded. */
export function PlanEditor({ plan }: { plan?: WorkoutPlan }) {
  const [initial] = useState(() => (plan ? toDraft(plan) : blankPlan()))
  const [draft, setDraft, clearDraft] = useDraft(`workout-plan:${plan?.id ?? 'nova'}`, initial)
  const [errors, setErrors] = useState<PlanErrors | null>(null)
  const [addedId, setAddedId] = useState<string>()
  const known = useLiveQuery(listKnownExercises) ?? []
  const form = useRef<HTMLFormElement>(null)
  const saving = useRef(false)

  useEffect(() => {
    if (errors) form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()
  }, [errors])

  const isChanged = contentOf(draft) !== contentOf(initial)
  const setExercises = (exercises: ExerciseDraft[]) => setDraft({ ...draft, exercises })

  function add() {
    const exercise = blankExercise()
    setAddedId(exercise.id)
    setExercises([...draft.exercises, exercise])
  }

  function move(index: number, offset: -1 | 1) {
    const exercises = [...draft.exercises]
    const [moved] = exercises.splice(index, 1)
    if (!moved) return
    exercises.splice(index + offset, 0, moved)
    setExercises(exercises)
  }

  function remove(exercise: ExerciseDraft, index: number) {
    setExercises(draft.exercises.filter((e) => e.id !== exercise.id))
    showToast('Exercício removido', {
      undo: () =>
        setDraft((now) => (now.exercises.some((e) => e.id === exercise.id) ? now : { ...now, exercises: now.exercises.toSpliced(index, 0, exercise) })),
    })
  }

  function discardChanges() {
    clearDraft(initial)
    setErrors(null)
    clearToasts()
    showToast('Alterações descartadas', { undo: () => setDraft(draft) })
  }

  async function save(event: FormEvent) {
    event.preventDefault()
    if (saving.current) return
    saving.current = true
    try {
      const problems = await savePlan(draft)
      setErrors(problems)
      if (problems) return
      clearDraft(initial)
      // An earlier undo would write this plan back as a draft.
      clearToasts()
      showToast('Ficha salva')
      navigate('/academia', { replace: true })
    } finally {
      saving.current = false
    }
  }

  async function removePlan(id: string) {
    navigate('/academia', { replace: true })
    const undo = await deletePlan(id)
    if (!undo) return
    clearDraft(initial)
    clearToasts()
    showToast('Ficha excluída', { undo })
  }

  return (
    <>
      <PageHeader title={plan ? 'Editar ficha' : 'Nova ficha'} back="/academia" />
      <form ref={form} onSubmit={save} onKeyDown={closeKeyboard} noValidate className="mx-auto max-w-xl">
        <TextField
          label="Nome da ficha"
          placeholder="Ex.: Treino A"
          enterKeyHint="done"
          value={draft.name}
          error={errors?.name}
          autoFocus={!plan}
          onChange={(e) => setDraft({ ...draft, name: e.target.value })}
        />
        <h2 className="mt-6 mb-3 text-xl font-bold">Exercícios</h2>
        {plan && (
          <p className="text-muted -mt-2 mb-3 text-sm">
            Repetições e carga valem só no primeiro treino. Depois, o app repete as do último.
          </p>
        )}
        <ol className="grid gap-3">
          {draft.exercises.map((exercise, index) => (
            <ExerciseFields
              key={exercise.id}
              exercise={exercise}
              saved={plan && initial.exercises.find((e) => e.id === exercise.id)}
              known={known}
              index={index}
              isLast={index === draft.exercises.length - 1}
              errors={errors?.exercises[exercise.id]}
              autoFocus={exercise.id === addedId}
              onChange={(next) => setExercises(draft.exercises.map((e) => (e.id === next.id ? next : e)))}
              onMove={(offset) => move(index, offset)}
              onRemove={() => remove(exercise, index)}
            />
          ))}
        </ol>
        {errors?.list && draft.exercises.length === 0 && (
          <p role="alert" className="text-danger">
            {errors.list}
          </p>
        )}
        <Button variant="secondary" icon={PlusIcon} className="mt-3 w-full" onClick={add}>
          Adicionar exercício
        </Button>
        <Button type="submit" className="mt-6 min-h-14 w-full text-lg">
          Salvar ficha
        </Button>
        {isChanged && (
          <Button variant="ghost" className="mt-2 w-full" onClick={discardChanges}>
            Descartar alterações
          </Button>
        )}
        {plan && (
          <Button variant="danger" icon={TrashIcon} className="mt-8 w-full" onClick={() => removePlan(plan.id)}>
            Excluir ficha
          </Button>
        )}
      </form>
    </>
  )
}

interface ExerciseFieldsProps {
  exercise: ExerciseDraft
  /** As it is in the saved plan. */
  saved?: ExerciseDraft
  known: KnownExercise[]
  index: number
  isLast: boolean
  errors?: PlanErrors['exercises'][string]
  autoFocus: boolean
  onChange: (exercise: ExerciseDraft) => void
  onMove: (offset: -1 | 1) => void
  onRemove: () => void
}

function ExerciseFields({ exercise, saved, known, index, isLast, errors, autoFocus, onChange, onMove, onRemove }: ExerciseFieldsProps) {
  const position = `exercício ${index + 1}`
  const values = useRef<HTMLDivElement>(null)
  /** What the last suggestion filled in, so choosing another one can replace it. */
  const filled = useRef<ExerciseDraft>(undefined)

  function pick(name: string) {
    // Taking the place of another exercise, the load saved for that one does not hold either.
    const old = saved && !isSameExercise(saved.name, name) ? saved : undefined
    const next = chooseExercise(exercise, known.find((e) => e.name === name) ?? { name, last: null }, filled.current ?? old)
    if (next.reps !== exercise.reps || next.load !== exercise.load) filled.current = next
    onChange(next)
    // The values are often right already: shows them and closes the keyboard, one Tab away from "Séries".
    values.current?.focus()
  }

  const field = (key: 'sets' | 'reps' | 'load') => ({
    value: exercise[key],
    error: errors?.[key],
    onChange: (e: { target: { value: string } }) => onChange({ ...exercise, [key]: e.target.value }),
  })
  return (
    <li className="bg-surface rounded-card p-4">
      <fieldset>
        <legend className="sr-only">Exercício {index + 1}</legend>
        <div className="mb-1 flex flex-wrap items-center">
          <span aria-hidden="true" className="text-muted flex-1 font-semibold">
            {index + 1}
          </span>
          <IconButton
            label={`Mover ${position} para cima`}
            icon={ChevronLeftIcon}
            className="rotate-90"
            disabled={index === 0}
            onClick={() => onMove(-1)}
          />
          <IconButton
            label={`Mover ${position} para baixo`}
            icon={ChevronLeftIcon}
            className="-rotate-90"
            disabled={isLast}
            onClick={() => onMove(1)}
          />
          <IconButton
            label={`Remover ${position}`}
            icon={TrashIcon}
            className="-mr-2"
            onClick={(e) => {
              if (!isTapOnNextRow(exercise.id, e.currentTarget.closest('ul, ol'), e.timeStamp)) onRemove()
            }}
          />
        </div>
        <ExerciseNameField
          value={exercise.name}
          error={errors?.name}
          autoFocus={autoFocus}
          own={known.map((e) => e.name)}
          onChange={(name) => onChange({ ...exercise, name })}
          onPick={pick}
        />
        <div
          ref={values}
          role="group"
          aria-label={`Séries, repetições e carga de ${exercise.name || position}`}
          tabIndex={-1}
          className="mt-3 grid grid-cols-[repeat(auto-fit,minmax(min(100%,4.75rem),1fr))] gap-2"
        >
          <TextField label="Séries" inputMode="numeric" {...field('sets')} />
          <TextField label="Repetições" inputMode="numeric" {...field('reps')} />
          <TextField label="Carga (kg)" inputMode="decimal" {...field('load')} />
        </div>
        <label className="mt-3 block">
          <span className="mb-1.5 block text-sm font-semibold">Descanso entre as séries</span>
          <select
            value={exercise.rest ?? ''}
            onChange={(e) => onChange({ ...exercise, rest: e.target.value })}
            className="border-control bg-surface text-ink h-12 w-full rounded-xl border px-3.5 text-base"
          >
            <option value="">O mesmo do app</option>
            {REST_DURATIONS.map((seconds) => (
              <option key={seconds} value={seconds}>
                {formatClock(seconds)}
              </option>
            ))}
          </select>
        </label>
      </fieldset>
    </li>
  )
}
