import { useRef, useState, type FormEvent } from 'react'
import type { Meal } from '@/shared/db'
import { nowTime, type Day } from '@/shared/lib/dates'
import { formatNumber, normalize } from '@/shared/lib/text'
import { useDraft } from '@/shared/lib/useDraft'
import { useLiveQuery } from '@/shared/lib/useLiveQuery'
import { Button, Sheet, showToast, TextField, TrashIcon } from '@/shared/ui'
import { addMeal, deleteMeal, MAX_KCAL, parseKcal, recentMeals, updateMeal } from './data'

interface MealSheetProps {
  /** Day that receives a new meal. */
  day: Day
  /** Meal to edit; without it, registers a new one. */
  meal?: Meal
  onClose: () => void
}

export function MealSheet({ day, meal, onClose }: MealSheetProps) {
  // An empty time means "not changed", so an old draft never brings back an old hour.
  const initial = meal ? { name: meal.name, kcal: String(meal.kcal), time: meal.time } : { name: '', kcal: '', time: '' }
  const [draft, setDraft, clearDraft] = useDraft(`calories.${meal?.id ?? 'new'}`, initial)
  const [openedAt] = useState(nowTime)
  const [error, setError] = useState<string | null>(null)
  const kcalField = useRef<HTMLInputElement>(null)
  const saving = useRef(false)

  const recent = useLiveQuery(() => recentMeals(50)) ?? []
  const typed = normalize(draft.name)
  const suggestions =
    meal || !typed
      ? []
      : recent
          .filter((m) => normalize(m.name).includes(typed) && !(normalize(m.name) === typed && String(m.kcal) === draft.kcal))
          .slice(0, 3)

  function finish() {
    clearDraft(initial)
    onClose()
  }

  async function save(event: FormEvent) {
    event.preventDefault()
    if (saving.current) return
    const kcal = parseKcal(draft.kcal)
    if (kcal === null) {
      setError(`Digite as calorias, de 0 a ${formatNumber(MAX_KCAL)}.`)
      kcalField.current?.focus()
      return
    }
    saving.current = true
    try {
      const input = { name: draft.name, kcal, time: draft.time || openedAt }
      if (meal) await updateMeal(meal.id, input)
      else await addMeal(day, input)
      finish()
    } finally {
      saving.current = false
    }
  }

  async function remove(id: string) {
    const undo = await deleteMeal(id)
    finish()
    showToast('Refeição excluída', { undo })
  }

  return (
    <Sheet title={meal ? 'Editar refeição' : 'Registrar refeição'} onClose={onClose}>
      <form onSubmit={save} className="grid gap-4">
        <div>
          <TextField
            label="Nome (opcional)"
            placeholder="Refeição"
            enterKeyHint="next"
            data-autofocus
            value={draft.name}
            onChange={(e) => setDraft({ ...draft, name: e.target.value })}
          />
          {suggestions.length > 0 && (
            <ul aria-label="Refeições recentes parecidas" className="mt-2 grid gap-1">
              {suggestions.map((m) => (
                <li key={m.id}>
                  <button
                    type="button"
                    className="bg-surface flex min-h-11 w-full items-center justify-between gap-3 rounded-xl px-3.5 py-2 text-left"
                    onClick={() => {
                      setDraft({ ...draft, name: m.name, kcal: String(m.kcal) })
                      setError(null)
                      kcalField.current?.focus()
                    }}
                  >
                    <span className="min-w-0 truncate">{m.name}</span>
                    <span className="text-muted shrink-0 text-sm tabular-nums">{formatNumber(m.kcal)} kcal</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="grid grid-cols-2 items-start gap-3">
          <TextField
            ref={kcalField}
            label="Calorias (kcal)"
            inputMode="numeric"
            enterKeyHint="done"
            value={draft.kcal}
            error={error}
            onChange={(e) => {
              setDraft({ ...draft, kcal: e.target.value })
              setError(null)
            }}
          />
          <TextField
            label="Horário"
            type="time"
            value={draft.time || openedAt}
            onChange={(e) => setDraft({ ...draft, time: e.target.value })}
          />
        </div>
        <Button type="submit">Salvar</Button>
        {meal && (
          <Button variant="ghost" icon={TrashIcon} onClick={() => remove(meal.id)}>
            Excluir refeição
          </Button>
        )}
      </form>
    </Sheet>
  )
}
