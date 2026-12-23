import { useRef, useState, type FormEvent } from 'react'
import type { Activity, ActivityKind } from '@/shared/db'
import { isDay, today } from '@/shared/lib/dates'
import { decimalText } from '@/shared/lib/text'
import { useDraft } from '@/shared/lib/useDraft'
import { useLiveQuery } from '@/shared/lib/useLiveQuery'
import { Button, Sheet, showFailedSave, showToast, TextArea, TextField, TrashIcon, UnsavedEdits } from '@/shared/ui'
import { addActivity, deleteActivity, describeActivity, lastMeasured, parseKm, parseMinutes, typeOf, updateActivity } from './activities'

interface Draft {
  /** Missing until chosen: a new one is of the day it is saved. */
  day?: string
  minutes: string
  km: string
  notes: string
}
const EMPTY: Draft = { minutes: '', km: '', notes: '' }
const toText = (value: number | null) => (value === null ? '' : decimalText(value))

/** Registers a workout without a plan, or edits `activity`. */
export function ActivitySheet({ kind, activity, onClose }: { kind: ActivityKind; activity?: Activity; onClose: () => void }) {
  const type = typeOf(kind)
  const [saved] = useState<Draft>(() =>
    activity ? { day: activity.day, minutes: toText(activity.minutes), km: toText(activity.km), notes: activity.notes } : EMPTY,
  )
  const [draft, setDraft, clearDraft] = useDraft<Draft>(`workout.activity.${activity?.id ?? kind}`, saved)
  const [errors, setErrors] = useState<Partial<Record<keyof Draft, string>>>({})
  const busy = useRef(false)
  const firstField = useRef<HTMLInputElement>(null)
  const last = useLiveQuery(() => lastMeasured(kind), kind)
  const canRepeat = !activity && last && !draft.minutes && !draft.km
  const day = draft.day ?? today()
  const change = (changes: Partial<Draft>) => {
    setDraft({ ...draft, ...changes })
    setErrors({})
  }

  /** A second tap before the panel closes must not run anything again. */
  async function once(action: () => Promise<void>) {
    if (busy.current) return
    busy.current = true
    try {
      await action()
      clearDraft(saved)
      onClose()
    } catch {
      busy.current = false
      showFailedSave()
    }
  }

  function save(event: FormEvent) {
    event.preventDefault()
    const [minutes, km] = [parseMinutes(draft.minutes), parseKm(draft.km)]
    const found: typeof errors = {}
    if (minutes === undefined) found.minutes = 'Use minutos. Ex.: 45'
    if (km === undefined) found.km = 'Ex.: 5,2'
    if (!isDay(day) || day > today()) found.day = 'Escolha hoje ou um dia que já passou.'
    setErrors(found)
    if (minutes === undefined || km === undefined || found.day) return
    const fields = { day, minutes, km, notes: draft.notes }
    void once(async () => {
      if (activity) return updateActivity(activity, fields)
      const { id } = await addActivity(kind, fields)
      showToast(type.saved, { undo: () => deleteActivity(id) })
    })
  }

  const remove = (id: string) =>
    once(async () => {
      const undo = await deleteActivity(id)
      if (undo) showToast('Treino excluído', { undo })
    })

  return (
    <Sheet title={type.name} onClose={onClose}>
      <form onSubmit={save} noValidate className="grid gap-4">
        {activity && <UnsavedEdits value={draft} saved={saved} onDiscard={() => { clearDraft(saved); setErrors({}) }} onRestore={setDraft} />}
        <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,8rem),1fr))] gap-3">
          {type.hasDistance && (
            <TextField
              ref={firstField}
              label="Distância (km)"
              inputMode="decimal"
              data-autofocus={!activity || undefined}
              value={draft.km}
              error={errors.km}
              onChange={(e) => change({ km: e.target.value })}
            />
          )}
          <TextField
            ref={type.hasDistance ? undefined : firstField}
            label="Duração (min)"
            inputMode="numeric"
            data-autofocus={(!activity && !type.hasDistance) || undefined}
            value={draft.minutes}
            error={errors.minutes}
            onChange={(e) => change({ minutes: e.target.value })}
          />
        </div>
        {canRepeat && (
          <button
            type="button"
            className="bg-surface min-h-11 justify-self-start rounded-full px-4 text-left text-sm font-semibold"
            onClick={() => {
              change({ minutes: toText(last.minutes), km: toText(last.km) })
              // This button goes away.
              firstField.current?.focus()
            }}
          >
            Igual ao último: {describeActivity(last)}
          </button>
        )}
        <TextField type="date" label="Dia" max={today()} value={day} error={errors.day} onChange={(e) => change({ day: e.target.value })} />
        <TextArea label="Anotação" rows={2} placeholder={type.notesHint} value={draft.notes} onChange={(e) => change({ notes: e.target.value })} />
        {!activity && <p className="text-muted -mt-1 text-sm">Tudo é opcional. Para só marcar que treinou, toque em Salvar.</p>}
        <div className="flex flex-wrap gap-3">
          {activity && (
            <Button variant="danger" icon={TrashIcon} onClick={() => remove(activity.id)}>
              Excluir
            </Button>
          )}
          <Button type="submit" className="flex-1">
            Salvar
          </Button>
        </div>
      </form>
    </Sheet>
  )
}
