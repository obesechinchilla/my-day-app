import { useRef, useState, type FormEvent } from 'react'
import type { Goal } from '@/shared/db'
import { decimalText } from '@/shared/lib/text'
import { useDraft } from '@/shared/lib/useDraft'
import { Button, Sheet, showFailedSave, showToast, Switch, TextField, TrashIcon, UnsavedEdits } from '@/shared/ui'
import { addGoal, deleteGoal, HORIZONS, MAX_FOCUSED, parseCount, possibleParents, updateGoal, type GoalView } from './goals'
import { GoalSelect } from './GoalSelect'

type Draft = Pick<Goal, 'name' | 'horizon' | 'parentId'> & { targetDay: string; targetCount: string; focus: boolean }
const EMPTY: Draft = { name: '', horizon: 'short', targetDay: '', targetCount: '', parentId: null, focus: true }

const toDraft = (goal: Goal): Draft => ({
  name: goal.name,
  horizon: goal.horizon,
  targetDay: goal.targetDay ?? '',
  targetCount: goal.targetCount === null ? '' : decimalText(goal.targetCount),
  parentId: goal.parentId,
  focus: goal.focused,
})

interface GoalSheetProps {
  /** Missing for a new one. */
  goal?: Goal
  /** Every goal, to choose the bigger one. */
  views: GoalView[]
  onClose: () => void
  onDeleted?: () => void
}

export function GoalSheet({ goal, views, onClose, onDeleted }: GoalSheetProps) {
  const [saved] = useState(() => (goal ? toDraft(goal) : EMPTY))
  const [draft, setDraft, clearDraft] = useDraft<Draft>(`planner.goal.${goal?.id ?? 'new'}`, saved)
  const [errors, setErrors] = useState<{ name?: string; targetCount?: string }>({})
  const [showMore] = useState(() => Boolean(draft.targetDay || draft.targetCount || draft.parentId))
  const busy = useRef(false)
  const change = (changes: Partial<Draft>) => {
    setDraft({ ...draft, ...changes })
    setErrors({})
  }
  const parents = possibleParents(views, goal)
  const hasRoom = views.filter((v) => v.goal.focused).length < MAX_FOCUSED

  /** A second tap before the panel closes must not run anything again. */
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
    const targetCount = draft.targetCount.trim() ? parseCount(draft.targetCount) : null
    const found = {
      ...(draft.name.trim() ? {} : { name: 'Escreva a meta.' }),
      ...(draft.targetCount.trim() && targetCount === null ? { targetCount: 'Use um número acima de zero. Ex.: 20' } : {}),
    }
    setErrors(found)
    if (Object.keys(found).length) return
    // It may have been deleted or closed since it was chosen.
    const parentId = parents.find((g) => g.id === draft.parentId)?.id ?? null
    const fields = { name: draft.name, horizon: draft.horizon, targetDay: draft.targetDay || null, targetCount, parentId }
    void once(async () => {
      if (goal) await updateGoal(goal.id, fields)
      else await addGoal(fields, draft.focus)
      clearDraft(goal ? { ...draft } : EMPTY)
      onClose()
      showToast(goal ? 'Meta salva' : 'Meta criada')
    })
  }

  const remove = (id: string) =>
    once(async () => {
      const undo = await deleteGoal(id)
      clearDraft(saved)
      onClose()
      onDeleted?.()
      if (undo) showToast('Meta excluída', { undo })
    })

  return (
    <Sheet title={goal ? 'Editar meta' : 'Nova meta'} onClose={onClose}>
      <form onSubmit={save} noValidate className="grid gap-4">
        {goal && <UnsavedEdits value={draft} saved={saved} onDiscard={() => { clearDraft(saved); setErrors({}) }} onRestore={setDraft} />}
        <TextField
          label="Meta"
          placeholder="Ex.: Ser fluente em inglês"
          enterKeyHint="done"
          data-autofocus={!goal || undefined}
          value={draft.name}
          error={errors.name}
          onChange={(e) => change({ name: e.target.value })}
        />
        <fieldset className="min-w-0">
          <legend className="mb-1.5 text-sm font-semibold">Prazo</legend>
          <div className="border-control bg-surface flex flex-wrap gap-1 rounded-3xl border p-1">
            {HORIZONS.map(({ value, name }) => (
              <label
                key={value}
                className="has-checked:bg-ink has-checked:text-canvas has-focus-visible:outline-planner-strong grid min-h-11 min-w-max flex-[1_0_30%] cursor-pointer place-items-center rounded-full px-1 text-center text-sm font-semibold has-focus-visible:outline-3"
              >
                <input type="radio" name="horizon" className="sr-only" checked={draft.horizon === value} onChange={() => change({ horizon: value })} />
                {name}
              </label>
            ))}
          </div>
          <p className="text-muted mt-1.5 text-sm">{HORIZONS.find((h) => h.value === draft.horizon)!.hint}</p>
        </fieldset>
        {!goal && hasRoom && (
          <Switch label="Em foco" hint={`Aparece em Hoje. Até ${MAX_FOCUSED} metas.`} checked={draft.focus} onChange={(focus) => change({ focus })} />
        )}
        <details open={showMore || undefined}>
          <summary className="flex min-h-11 cursor-pointer items-center font-semibold underline underline-offset-4">Data, número e meta maior</summary>
          <div className="mt-2 grid gap-4">
            <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,8rem),1fr))] gap-3">
              <TextField type="date" label="Data (opcional)" value={draft.targetDay} onChange={(e) => change({ targetDay: e.target.value })} />
              <TextField
                label="Número a alcançar"
                placeholder="Ex.: 20"
                inputMode="decimal"
                value={draft.targetCount}
                error={errors.targetCount}
                onChange={(e) => change({ targetCount: e.target.value })}
              />
            </div>
            {parents.length > 0 && (
              <GoalSelect label="Faz parte de" none="Nenhuma" goals={parents} value={draft.parentId} onChange={(parentId) => change({ parentId })} />
            )}
          </div>
        </details>
        <div className="flex flex-wrap gap-3">
          {goal && (
            <Button variant="danger" icon={TrashIcon} onClick={() => remove(goal.id)}>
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
