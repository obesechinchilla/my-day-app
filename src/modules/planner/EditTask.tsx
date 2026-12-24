import { useRef, useState, type FormEvent } from 'react'
import type { Goal, Task, TaskRepeat } from '@/shared/db'
import type { Day } from '@/shared/lib/dates'
import { useDraft } from '@/shared/lib/useDraft'
import { Button, RepeatIcon, Sheet, showFailedSave, showToast, TextField, TrashIcon, UnsavedEdits } from '@/shared/ui'
import { deleteTask, startRepeating, stopRepeat, updateFromTask, updateTask, type TaskFields } from './data'
import { GoalSelect } from './GoalSelect'
import { movedText } from './movedText'
import { repeatText, sameDays } from './repeats'
import { WeekdayPicker } from './WeekdayPicker'

interface Draft extends Partial<TaskFields> {
  weekdays?: number[]
  /** Applies to the rule too, not only to this day. */
  next?: boolean
}

interface EditTaskProps {
  task: Task
  /** Rule of the task, if it is still going on. */
  repeat?: TaskRepeat
  goals: Goal[]
  today: Day
  onClose: () => void
}

export function EditTask({ task, repeat, goals, today, onClose }: EditTaskProps) {
  // Only what was edited, so an old draft never reverts other changes to the task.
  const [draft, setDraft, clearDraft] = useDraft<Draft>(`planner.edit.${task.id}`, {})
  const [error, setError] = useState<string | null>(null)
  const [weekdaysError, setWeekdaysError] = useState(false)
  // One that ended stays while the task still has it.
  const choices = goals.filter((g) => g.status === 'active' || g.id === task.goalId)
  // A goal chosen in an old draft may have been deleted or closed since.
  const goalId = draft.goalId === undefined ? task.goalId : (choices.find((g) => g.id === draft.goalId)?.id ?? null)
  const fields = { title: draft.title ?? task.title, day: draft.day ?? task.day, time: draft.time ?? task.time, goalId }
  const weekdays = draft.weekdays ?? repeat?.weekdays ?? []
  const next = Boolean(repeat && draft.next)
  const showWeekdays = repeat ? next : draft.weekdays !== undefined

  const isChanged =
    fields.title !== task.title ||
    fields.day !== task.day ||
    (fields.time || null) !== task.time ||
    fields.goalId !== task.goalId ||
    next ||
    (draft.weekdays !== undefined && !sameDays(draft.weekdays, repeat?.weekdays ?? []))
  /** A second tap before the panel closes must not run anything again. Released only to try again. */
  const busy = useRef(false)
  async function once(action: () => Promise<void>) {
    if (busy.current) return
    busy.current = true
    try {
      await action()
    } catch {
      busy.current = false
      showFailedSave()
    }
  }

  function save(event: FormEvent) {
    event.preventDefault()
    if (!fields.title.trim()) return setError('Escreva um título para a tarefa.')
    if (showWeekdays && !weekdays.length) return setWeekdaysError(true)
    const starts = !repeat && weekdays.length > 0
    void once(async () => {
      if (next) await updateFromTask(task.id, fields, weekdays)
      else if (starts) await startRepeating(task.id, fields, weekdays)
      else await updateTask(task.id, fields)
      finish()
      if (fields.day !== task.day) showToast(await movedText(task.id, fields.day, today))
      else if (starts) showToast(`Tarefa ${repeatText(weekdays)}`)
    })
  }

  function finish() {
    clearDraft({})
    onClose()
  }

  const remove = () =>
    once(async () => {
      const undo = await deleteTask(task.id)
      finish()
      if (undo) showToast(repeat ? 'Tarefa excluída só neste dia' : 'Tarefa excluída', { undo })
    })

  const stop = (repeatId: string) =>
    once(async () => {
      const undo = await stopRepeat(repeatId)
      finish()
      showToast('A tarefa parou de repetir', { undo })
    })

  const picker = showWeekdays && (
    <WeekdayPicker
      value={weekdays}
      error={weekdaysError && (repeat ? 'Escolha um dia ou toque em Parar de repetir.' : 'Escolha pelo menos um dia.')}
      onChange={(days) => {
        setDraft({ ...draft, weekdays: days })
        setWeekdaysError(false)
      }}
    />
  )

  return (
    <Sheet title="Editar tarefa" onClose={onClose}>
      <form onSubmit={save} className="grid gap-4">
        <UnsavedEdits
          value={isChanged ? draft : {}}
          saved={{}}
          onDiscard={() => {
            clearDraft({})
            setError(null)
            setWeekdaysError(false)
          }}
          onRestore={setDraft}
        />
        <TextField
          label="Título"
          enterKeyHint="done"
          error={error}
          value={fields.title}
          onChange={(e) => {
            setDraft({ ...draft, title: e.target.value })
            setError(null)
          }}
        />
        <div className="grid grid-cols-2 gap-3">
          <TextField
            type="date"
            label="Dia"
            required
            value={fields.day}
            onChange={(e) => setDraft({ ...draft, day: e.target.value })}
          />
          <TextField
            type="time"
            label="Horário (opcional)"
            value={fields.time ?? ''}
            onChange={(e) => setDraft({ ...draft, time: e.target.value })}
          />
        </div>

        {choices.length > 0 && (
          <GoalSelect label="Meta" none="Sem meta" goals={choices} value={fields.goalId} onChange={(goalId) => setDraft({ ...draft, goalId })} />
        )}

        {repeat ? (
          <fieldset className="grid min-w-0 gap-2">
            <legend className="mb-1.5 text-sm font-semibold">{/* Short names of days already end in a full stop. */}
              Esta tarefa {repeatText(repeat.weekdays).replace(/\.$/, '')}. Mudar:</legend>
            <div className="border-control bg-surface grid grid-cols-2 gap-1 rounded-3xl border p-1">
              {[false, true].map((value) => (
                <label
                  key={String(value)}
                  className="has-checked:bg-ink has-checked:text-canvas has-focus-visible:outline-planner-strong grid min-h-11 cursor-pointer place-items-center rounded-full px-1 text-center text-sm font-semibold has-focus-visible:outline-3"
                >
                  <input
                    type="radio"
                    name="scope"
                    className="sr-only"
                    checked={next === value}
                    onChange={() => setDraft({ ...draft, next: value })}
                  />
                  {value ? 'Este e os próximos' : 'Só este dia'}
                </label>
              ))}
            </div>
            {picker}
            {next && <p className="text-muted text-sm">As concluídas não mudam. O campo Dia move só esta.</p>}
          </fieldset>
        ) : (
          <div className="grid gap-2">
            <Button
              variant="secondary"
              icon={RepeatIcon}
              aria-expanded={showWeekdays}
              onClick={() => setDraft({ ...draft, weekdays: showWeekdays ? undefined : [] })}
              className="justify-self-start"
            >
              Repetir
            </Button>
            {picker}
          </div>
        )}

        <div className="flex flex-wrap gap-3">
          <Button variant="danger" icon={TrashIcon} onClick={remove}>
            Excluir
          </Button>
          <Button type="submit" className="flex-1">
            Salvar
          </Button>
        </div>

        {repeat && (
          <div className="border-line border-t pt-4">
            <Button variant="secondary" onClick={() => stop(repeat.id)} className="w-full">
              Parar de repetir
            </Button>
            <p className="text-muted mt-1.5 text-sm">
              {!task.completedAt && task.day >= today
                ? 'Tira esta e as outras em aberto de hoje em diante. As concluídas e as de dias anteriores ficam.'
                : 'Tira as que estão em aberto de hoje em diante. Esta fica.'}
            </p>
          </div>
        )}
      </form>
    </Sheet>
  )
}
