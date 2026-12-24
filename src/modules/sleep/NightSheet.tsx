import { useRef, useState, type FormEvent } from 'react'
import type { Night } from '@/shared/db'
import { formatDay, isDay, nowTime, today, type Day } from '@/shared/lib/dates'
import { formatMinutes } from '@/shared/lib/text'
import { useDraft } from '@/shared/lib/useDraft'
import { Button, Sheet, showFailedSave, showToast, TextField, TrashIcon, UnsavedEdits } from '@/shared/ui'
import { addNight, deleteNight, minutesAsleep, updateNight, type NightFields } from './data'

/** Only what was typed. A new night left for another day starts over. */
type Draft = Partial<NightFields> & { typedOn?: Day }
const EMPTY: Draft = {}

interface NightSheetProps {
  /** Night to edit; without it, registers a new one. */
  night?: Night
  /** Latest one: most nights have similar times. */
  last?: Night
  onClose: () => void
}

export function NightSheet({ night, last, onClose }: NightSheetProps) {
  const [stored, setDraft, clearDraft] = useDraft<Draft>(`sleep.${night?.id ?? 'new'}`, EMPTY)
  const now = today()
  /** Stays the same past midnight, so nothing typed is lost. */
  const [openedOn] = useState(now)
  const draft = night || stored.typedOn === openedOn ? stored : EMPTY
  const saved: NightFields = night ?? { day: openedOn, bedTime: last?.bedTime ?? '23:00', wakeTime: last?.wakeTime ?? '07:00' }
  const fields: NightFields = { day: draft.day ?? saved.day, bedTime: draft.bedTime ?? saved.bedTime, wakeTime: draft.wakeTime ?? saved.wakeTime }
  const minutes = minutesAsleep(fields)
  const isChanged = fields.day !== saved.day || fields.bedTime !== saved.bedTime || fields.wakeTime !== saved.wakeTime
  const [errors, setErrors] = useState<{ day?: string; wakeTime?: string }>({})
  const busy = useRef(false)

  const change = (changes: Partial<NightFields>) => {
    setDraft({ ...draft, ...changes, typedOn: openedOn })
    setErrors({})
  }

  /** A second tap before the panel closes must not run anything again. False keeps it open. */
  async function once(action: () => Promise<boolean>) {
    if (busy.current) return
    busy.current = true
    try {
      if (await action()) {
        clearDraft(EMPTY)
        onClose()
      } else busy.current = false
    } catch {
      busy.current = false
      showFailedSave()
    }
  }

  function save(event: FormEvent) {
    event.preventDefault()
    const found: typeof errors = {}
    if (!isDay(fields.day) || fields.day > now) found.day = 'Escolha hoje ou um dia que já passou.'
    if (minutes === null) found.wakeTime = 'Preencha os dois horários, diferentes um do outro.'
    // Before sleeping, at 00:30, the usual times would be saved as a night that did not happen yet.
    else if (isChanged || !night) {
      if (fields.day === now && fields.wakeTime > nowTime()) found.wakeTime = 'Hoje ainda não chegou neste horário. Se foi outra noite, mude o dia.'
    }
    setErrors(found)
    if (found.day || found.wakeTime) return
    void once(async () => {
      const added = night ? null : await addNight(fields)
      if (night ? !(await updateNight(night.id, fields)) : !added) {
        setErrors({ day: 'Este dia já tem uma noite. Para mudar, toque nela na lista.' })
        return false
      }
      if (added) showToast('Noite registrada', { undo: () => deleteNight(added.id) })
      return true
    })
  }

  const remove = (id: string) =>
    once(async () => {
      const undo = await deleteNight(id)
      if (undo) {
        showToast('Noite excluída', {
          undo: async () => {
            if (!(await undo())) showToast('Este dia já tem outra noite')
          },
        })
      }
      return true
    })

  return (
    <Sheet title={night ? 'Editar noite' : 'Como foi a noite?'} onClose={onClose}>
      <form onSubmit={save} noValidate className="grid gap-4">
        {night && <UnsavedEdits value={isChanged ? draft : EMPTY} saved={EMPTY} onDiscard={() => { clearDraft(EMPTY); setErrors({}) }} onRestore={setDraft} />}
        <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,8rem),1fr))] items-start gap-3">
          <TextField type="time" label="Dormi às" value={fields.bedTime} onChange={(e) => change({ bedTime: e.target.value })} />
          <TextField type="time" label="Acordei às" value={fields.wakeTime} error={errors.wakeTime} onChange={(e) => change({ wakeTime: e.target.value })} />
        </div>
        <div>
          <p className="text-sm font-semibold">Tempo de sono</p>
          <output className="text-sleep-ink block text-3xl font-extrabold tabular-nums">{minutes === null ? '–' : formatMinutes(minutes)}</output>
        </div>
        <TextField
          type="date"
          label="Dia em que acordei"
          max={now}
          value={fields.day}
          error={errors.day}
          hint={isDay(fields.day) && fields.day <= now ? formatDay(fields.day, now) : undefined}
          onChange={(e) => change({ day: e.target.value })}
        />
        <div className="flex flex-wrap gap-3">
          {night && (
            <Button variant="danger" icon={TrashIcon} onClick={() => remove(night.id)}>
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
