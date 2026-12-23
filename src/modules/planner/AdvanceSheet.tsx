import { useRef, useState, type FormEvent } from 'react'
import type { Goal, GoalAdvance } from '@/shared/db'
import { today } from '@/shared/lib/dates'
import { decimalText } from '@/shared/lib/text'
import { useDraft } from '@/shared/lib/useDraft'
import { Button, Sheet, showFailedSave, showToast, TextField, TrashIcon, UnsavedEdits } from '@/shared/ui'
import { addAdvance, deleteAdvance, parseCount, updateAdvance } from './goals'

interface Draft {
  text: string
  amount: string
  /** Only when editing: a new one is of today. */
  day?: string
}

/** Writes down something done for the goal, or edits `advance`. */
export function AdvanceSheet({ goal, advance, onClose }: { goal: Goal; advance?: GoalAdvance; onClose: () => void }) {
  const [saved] = useState<Draft>(() => (advance ? { text: advance.text, amount: decimalText(advance.amount), day: advance.day } : { text: '', amount: '1' }))
  const [draft, setDraft, clearDraft] = useDraft<Draft>(`planner.advance.${advance?.id ?? goal.id}`, saved)
  const [errors, setErrors] = useState<{ text?: string; amount?: string; day?: string }>({})
  const busy = useRef(false)
  const change = (changes: Partial<Draft>) => {
    setDraft({ ...draft, ...changes })
    setErrors({})
  }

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
    const amount = goal.targetCount === null ? (advance?.amount ?? 1) : parseCount(draft.amount)
    const day = advance ? (draft.day ?? '') : today()
    const found = {
      ...(draft.text.trim() ? {} : { text: 'Escreva o que você fez.' }),
      ...(amount === null ? { amount: 'Use um número acima de zero.' } : {}),
      ...(!day || day > today() ? { day: 'Escolha hoje ou um dia que já passou.' } : {}),
    }
    setErrors(found)
    if (amount === null || Object.keys(found).length) return
    const fields = { text: draft.text, amount, day }
    void once(async () => {
      if (advance) return updateAdvance(advance.id, fields)
      const { id } = await addAdvance(goal.id, fields)
      showToast('Avanço registrado', { undo: () => deleteAdvance(id) })
    })
  }

  const remove = (id: string) =>
    once(async () => {
      const undo = await deleteAdvance(id)
      if (undo) showToast('Avanço excluído', { undo })
    })

  return (
    <Sheet title={advance ? 'Editar avanço' : 'O que você fez?'} onClose={onClose}>
      <form onSubmit={save} noValidate className="grid gap-4">
        {advance && <UnsavedEdits value={draft} saved={saved} onDiscard={() => { clearDraft(saved); setErrors({}) }} onRestore={setDraft} />}
        {!advance && <p className="text-muted -mt-2 break-words">{goal.name}</p>}
        <TextField
          label="Avanço"
          placeholder="Ex.: Estudei 30 minutos"
          enterKeyHint="done"
          data-autofocus={!advance || undefined}
          value={draft.text}
          error={errors.text}
          onChange={(e) => change({ text: e.target.value })}
        />
        {(goal.targetCount !== null || advance) && (
          <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,8rem),1fr))] gap-3">
            {goal.targetCount !== null && (
              <TextField label="Quanto somar" inputMode="decimal" value={draft.amount} error={errors.amount} onChange={(e) => change({ amount: e.target.value })} />
            )}
            {advance && <TextField type="date" label="Dia" max={today()} value={draft.day ?? ''} error={errors.day} onChange={(e) => change({ day: e.target.value })} />}
          </div>
        )}
        <div className="flex flex-wrap gap-3">
          {advance && (
            <Button variant="danger" icon={TrashIcon} onClick={() => remove(advance.id)}>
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
