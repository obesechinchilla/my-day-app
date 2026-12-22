import { useRef, useState, type FormEvent } from 'react'
import type { Macros, Meal } from '@/shared/db'
import { nowTime, type Day } from '@/shared/lib/dates'
import { formatNumber, normalize } from '@/shared/lib/text'
import { useDraft } from '@/shared/lib/useDraft'
import { useLiveQuery } from '@/shared/lib/useLiveQuery'
import { Button, Sheet, showToast, TextField, TrashIcon } from '@/shared/ui'
import {
  addMeal,
  deleteMeal,
  kcalByWeight,
  macrosByWeight,
  MAX_GRAMS,
  MAX_KCAL,
  MAX_KCAL_PER_100G,
  parseGrams,
  parseKcal,
  parseKcalPer100g,
  recentFoods,
  recentMeals,
  updateMeal,
} from './data'
import { findFoods } from './findFoods'
import { MacroList } from './MacroList'

const MODES = [[false, 'Total'], [true, 'Por peso']] as const

interface MealSheetProps {
  /** Day that receives a new meal. */
  day: Day
  /** Meal to edit; without it, registers a new one. */
  meal?: Meal
  onClose: () => void
}

/** Same decimal separator the user types. */
const decimalText = (value: number) => String(value).replace('.', ',')

export function MealSheet({ day, meal, onClose }: MealSheetProps) {
  // An empty time means "not changed", so an old draft never brings back an old hour.
  const [lastByWeight, rememberByWeight] = useDraft('calories.byWeight', false)
  const initial = {
    name: meal?.name ?? '',
    kcal: meal ? String(meal.kcal) : '',
    time: meal?.time ?? '',
    byWeight: meal ? !!meal.weight : lastByWeight,
    grams: meal?.weight ? decimalText(meal.weight.grams) : '',
    per100: meal?.weight ? decimalText(meal.weight.kcalPer100g) : '',
    macros: (meal?.weight?.macrosPer100g ?? null) as Macros | null,
  }
  const [stored, setDraft, clearDraft] = useDraft(`calories.${meal?.id ?? 'new'}`, initial)
  // Drafts written by earlier versions have fewer fields.
  const draft = { ...initial, ...stored }
  const [openedAt] = useState(nowTime)
  const [error, setError] = useState<{ field: 'kcal' | 'grams' | 'per100'; message: string } | null>(null)
  const errorIn = (field: string) => (error?.field === field ? error.message : null)
  const kcalField = useRef<HTMLInputElement>(null)
  const gramsField = useRef<HTMLInputElement>(null)
  const per100Field = useRef<HTMLInputElement>(null)
  const saving = useRef(false)

  const grams = parseGrams(draft.grams)
  const kcalPer100g = parseKcalPer100g(draft.per100)
  const weight = grams === null || kcalPer100g === null ? null : { grams, kcalPer100g, macrosPer100g: draft.macros }
  const macros = weight && macrosByWeight(weight)

  const recent = useLiveQuery(() => recentMeals(50)) ?? []
  const ownFoods = useLiveQuery(() => recentFoods(50)) ?? []
  const typed = normalize(draft.name)
  const suggestions =
    meal || !typed
      ? []
      : recent
          .filter((m) => normalize(m.name).includes(typed) && !(normalize(m.name) === typed && String(m.kcal) === draft.kcal))
          .slice(0, 3)
  const foodSuggestions = findFoods(draft.name, ownFoods, 4)
  // Once a food is chosen, the list gives its space to the weight.
  const chosen = foodSuggestions.some((f) => normalize(f.name) === typed && f.kcalPer100g === kcalPer100g)

  function finish() {
    clearDraft(initial)
    onClose()
  }

  async function save(event: FormEvent) {
    event.preventDefault()
    if (saving.current) return
    const kcal = parseKcal(draft.kcal)
    if (draft.byWeight && grams === null) {
      setError({ field: 'grams', message: `Digite o peso, até ${formatNumber(MAX_GRAMS)} g.` })
      return gramsField.current?.focus()
    }
    if (draft.byWeight && kcalPer100g === null) {
      setError({ field: 'per100', message: `Digite de 0 a ${formatNumber(MAX_KCAL_PER_100G)}.` })
      return per100Field.current?.focus()
    }
    if (!draft.byWeight && kcal === null) {
      setError({ field: 'kcal', message: `Digite as calorias, de 0 a ${formatNumber(MAX_KCAL)}.` })
      return kcalField.current?.focus()
    }
    saving.current = true
    try {
      const input = { name: draft.name, kcal: kcal ?? 0, weight: draft.byWeight ? weight : null, time: draft.time || openedAt }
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
        <fieldset className="bg-surface grid grid-cols-2 rounded-full p-1">
          <legend className="sr-only">Como informar as calorias</legend>
          {MODES.map(([byWeight, label]) => (
            <label
              key={label}
              className="has-checked:bg-ink has-checked:text-canvas has-focus-visible:outline-planner-strong grid min-h-11 cursor-pointer place-items-center rounded-full text-sm font-semibold has-focus-visible:outline-3"
            >
              <input
                type="radio"
                name="meal-mode"
                className="sr-only"
                checked={draft.byWeight === byWeight}
                onChange={() => {
                  setDraft({ ...draft, byWeight })
                  if (!meal) rememberByWeight(byWeight)
                  setError(null)
                }}
              />
              {label}
            </label>
          ))}
        </fieldset>
        <div>
          <TextField
            label="Nome (opcional)"
            placeholder={draft.byWeight ? 'Ex.: arroz' : 'Refeição'}
            enterKeyHint="next"
            data-autofocus
            value={draft.name}
            onChange={(e) => setDraft({ ...draft, name: e.target.value })}
          />
          {draft.byWeight && !chosen && foodSuggestions.length > 0 && (
            <ul aria-label="Alimentos parecidos" className="mt-2 grid gap-1">
              {foodSuggestions.map((food) => (
                <li key={food.name}>
                  <button
                    type="button"
                    className="bg-surface flex min-h-11 w-full items-center justify-between gap-3 rounded-xl px-3.5 py-2 text-left"
                    onClick={() => {
                      setDraft({ ...draft, name: food.name, per100: decimalText(food.kcalPer100g), macros: food.macrosPer100g })
                      setError(null)
                      gramsField.current?.focus()
                    }}
                  >
                    <span className="min-w-0 break-words">{food.name}</span>
                    <span className="text-muted shrink-0 text-sm tabular-nums">{formatNumber(food.kcalPer100g)} kcal</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {!draft.byWeight && suggestions.length > 0 && (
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
        {draft.byWeight && (
          <div className="grid grid-cols-2 items-start gap-3">
            <TextField
              ref={gramsField}
              label="Peso (g)"
              inputMode="decimal"
              enterKeyHint="done"
              value={draft.grams}
              error={errorIn('grams')}
              onChange={(e) => {
                setDraft({ ...draft, grams: e.target.value })
                setError(null)
              }}
            />
            <TextField
              ref={per100Field}
              label="kcal em 100 g"
              hint="Da lista ou do rótulo"
              inputMode="decimal"
              enterKeyHint="done"
              value={draft.per100}
              error={errorIn('per100')}
              onChange={(e) => {
                // Other calories mean another food, so the macros no longer apply.
                setDraft({ ...draft, per100: e.target.value, macros: null })
                setError(null)
              }}
            />
          </div>
        )}
        <div className="grid grid-cols-2 items-start gap-3">
          {draft.byWeight ? (
            <div>
              <p className="mb-1.5 text-sm font-semibold">Calorias</p>
              <output aria-label="Calorias calculadas" className="flex h-12 items-center text-2xl font-extrabold tabular-nums">
                {weight ? `${formatNumber(kcalByWeight(weight))} kcal` : '–'}
              </output>
            </div>
          ) : (
            <TextField
              ref={kcalField}
              label="Calorias (kcal)"
              inputMode="numeric"
              enterKeyHint="done"
              value={draft.kcal}
              error={errorIn('kcal')}
              onChange={(e) => {
                setDraft({ ...draft, kcal: e.target.value })
                setError(null)
              }}
            />
          )}
          <TextField
            label="Horário"
            type="time"
            value={draft.time || openedAt}
            onChange={(e) => setDraft({ ...draft, time: e.target.value })}
          />
        </div>
        {draft.byWeight && macros && <MacroList macros={macros} label="Macros calculados" />}
        <Button type="submit">Salvar</Button>
        {draft.byWeight && (
          <p className="text-muted text-sm">
            Lista de alimentos: TACO, 4ª edição (NEPA/UNICAMP, 2011) e USDA. Os valores variam com a marca e o preparo.
          </p>
        )}
        {meal && (
          <Button variant="ghost" icon={TrashIcon} onClick={() => remove(meal.id)}>
            Excluir refeição
          </Button>
        )}
      </form>
    </Sheet>
  )
}
