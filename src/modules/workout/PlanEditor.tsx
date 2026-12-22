import { useEffect, useRef, useState, type FormEvent } from 'react'
import type { WorkoutPlan } from '@/shared/db'
import { navigate } from '@/shared/lib/router'
import { useDraft } from '@/shared/lib/useDraft'
import { Button, ChevronLeftIcon, IconButton, PageHeader, PlusIcon, showToast, TextField, TrashIcon } from '@/shared/ui'
import { blankExercise, blankPlan, deletePlan, savePlan, toDraft, type ExerciseDraft, type PlanErrors } from './data'

/** Creates a plan, or edits `plan`. What is typed is kept as a draft until saved or discarded. */
export function PlanEditor({ plan }: { plan?: WorkoutPlan }) {
  const [initial] = useState(() => (plan ? toDraft(plan) : blankPlan()))
  const [draft, setDraft, clearDraft] = useDraft(`workout-plan:${plan?.id ?? 'nova'}`, initial)
  const [errors, setErrors] = useState<PlanErrors | null>(null)
  const [addedId, setAddedId] = useState<string>()
  const form = useRef<HTMLFormElement>(null)
  /** For undo buttons, which run after later edits. */
  const latest = useRef(draft)
  useEffect(() => {
    latest.current = draft
  })

  useEffect(() => {
    if (errors) form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()
  }, [errors])

  const isChanged = JSON.stringify(draft) !== JSON.stringify(initial)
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
      undo: () => setDraft({ ...latest.current, exercises: latest.current.exercises.toSpliced(index, 0, exercise) }),
    })
  }

  function discardChanges() {
    clearDraft(initial)
    setErrors(null)
    showToast('Alterações descartadas', { undo: () => setDraft(draft) })
  }

  async function save(event: FormEvent) {
    event.preventDefault()
    const problems = await savePlan(draft)
    setErrors(problems)
    if (problems) return
    clearDraft(initial)
    showToast('Ficha salva')
    navigate('/academia', { replace: true })
  }

  async function removePlan(id: string) {
    navigate('/academia', { replace: true })
    const undo = await deletePlan(id)
    clearDraft(initial)
    showToast('Ficha excluída', { undo })
  }

  return (
    <>
      <PageHeader title={plan ? 'Editar ficha' : 'Nova ficha'} back="/academia" />
      <form ref={form} onSubmit={save} noValidate className="mx-auto max-w-xl">
        <TextField
          label="Nome da ficha"
          placeholder="Ex.: Treino A"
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
  index: number
  isLast: boolean
  errors?: PlanErrors['exercises'][string]
  autoFocus: boolean
  onChange: (exercise: ExerciseDraft) => void
  onMove: (offset: -1 | 1) => void
  onRemove: () => void
}

function ExerciseFields({ exercise, index, isLast, errors, autoFocus, onChange, onMove, onRemove }: ExerciseFieldsProps) {
  const position = `exercício ${index + 1}`
  const field = (key: 'name' | 'sets' | 'reps' | 'load') => ({
    value: exercise[key],
    error: errors?.[key],
    onChange: (e: { target: { value: string } }) => onChange({ ...exercise, [key]: e.target.value }),
  })
  return (
    <li className="bg-surface rounded-card p-4">
      <fieldset>
        <legend className="sr-only">Exercício {index + 1}</legend>
        <div className="mb-1 flex items-center">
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
          <IconButton label={`Remover ${position}`} icon={TrashIcon} className="-mr-2" onClick={onRemove} />
        </div>
        <TextField label="Exercício" placeholder="Ex.: Supino" autoFocus={autoFocus} {...field('name')} />
        <div className="mt-3 grid grid-cols-3 gap-2">
          <TextField label="Séries" inputMode="numeric" {...field('sets')} />
          <TextField label="Repetições" inputMode="numeric" {...field('reps')} />
          <TextField label="Carga (kg)" inputMode="decimal" {...field('load')} />
        </div>
      </fieldset>
    </li>
  )
}
