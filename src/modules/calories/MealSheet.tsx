import { useRef, useState, type FormEvent } from 'react'
import { flushSync } from 'react-dom'
import type { Macros, Meal } from '@/shared/db'
import { formatDay, isDay, nowTime, type Day } from '@/shared/lib/dates'
import { decimalText, formatNumber, normalize } from '@/shared/lib/text'
import { useDraft } from '@/shared/lib/useDraft'
import { useLiveQuery } from '@/shared/lib/useLiveQuery'
import { isRepeatTap } from '@/shared/lib/tapGuard'
import { useToday } from '@/shared/lib/useToday'
import { Button, RepeatIcon, Sheet, showToast, TextField, TrashIcon, UnsavedEdits } from '@/shared/ui'
import { addMeal, deleteMeal, kcalByWeight, macrosByWeight, MAX_KCAL, mealsForNow, parseKcal, recentMeals, setMealsTime, totalKcal, updateMeal } from './data'
import { FoodSource, FoodSuggestions, goOnEnter, readWeight, WeightFields, type FoodError } from './FoodFields'
import { focusWeight } from './focusWeight'
import { showEaten, showMealSaved, showPlateSaved, type PlateItem } from './feedback'
import { MacroList } from './MacroList'
import { repeatMeal } from './recipes'

/** Value of the button that saves and goes on to another food. */
const MORE = 'more'

const MODES = [[false, 'Total'], [true, 'Por peso']] as const

interface MealSheetProps {
  /** Day that receives a new meal. */
  day: Day
  /** Meal to edit; without it, registers a new one. */
  meal?: Meal
  /** Before anything is typed, offers usual meals to repeat with one tap. For where they are not already on the screen. */
  canRepeat?: boolean
  onClose: () => void
}

export function MealSheet({ day, meal, canRepeat = false, onClose }: MealSheetProps) {
  // An empty time means "not changed", so an old draft never brings back an old hour.
  const [lastByWeight, rememberByWeight] = useDraft('calories.byWeight', false)
  const initial = {
    name: meal?.name ?? '',
    kcal: meal ? String(meal.kcal) : '',
    time: meal?.time ?? '',
    /** Day the time was typed for: in a draft found on another day, it no longer holds. */
    timeDay: day,
    /** Only for a meal being edited. */
    day: meal?.day ?? day,
    byWeight: meal ? !!meal.weight : lastByWeight,
    grams: meal?.weight ? decimalText(meal.weight.grams) : '',
    per100: meal?.weight ? decimalText(meal.weight.kcalPer100g) : '',
    macros: (meal?.weight?.macrosPer100g ?? null) as Macros | null,
  }
  const [stored, setDraft, clearDraft] = useDraft(`calories.${meal?.id ?? 'new'}`, initial)
  // Drafts written by earlier versions have fewer fields.
  const draft = { ...initial, ...stored, timeDay: day, ...(meal || stored.timeDay === day ? {} : { time: '' }) }
  const [openedAt] = useState(nowTime)
  const [error, setError] = useState<FoodError | { field: 'kcal'; message: string } | null>(null)
  /** Foods of this meal already registered, while more are added. */
  const [plate, setPlate] = useState<PlateItem[]>([])
  const nameField = useRef<HTMLInputElement>(null)
  const kcalField = useRef<HTMLInputElement>(null)
  const gramsField = useRef<HTMLInputElement>(null)
  const per100Field = useRef<HTMLInputElement>(null)
  const saving = useRef(false)
  const today = useToday()

  const read = readWeight(draft)
  const weight = 'weight' in read ? read.weight : null
  const macros = weight && macrosByWeight(weight)
  const kcal = parseKcal(draft.kcal)
  /** First field still to fill, where Enter on the name goes. */
  const pending = draft.byWeight ? ('error' in read ? (read.error.field === 'grams' ? gramsField : per100Field) : null) : kcal === null ? kcalField : null

  const recent = useLiveQuery(() => recentMeals(50)) ?? []
  const typed = normalize(draft.name)
  const suggestions =
    meal || !typed
      ? []
      : recent
          .filter((m) => normalize(m.name).includes(typed) && !(normalize(m.name) === typed && String(m.kcal) === draft.kcal))
          .slice(0, 3)
  const usual = useLiveQuery(() => (canRepeat ? mealsForNow(3) : Promise.resolve([]))) ?? []
  // Past midnight, the current time would no longer be of that day.
  const showsUsual = !plate.length && !typed && !draft.kcal && !draft.byWeight && day === today && usual.length > 0

  /** Some foods were registered and no other was started: there is nothing left to save. */
  const isDone = plate.length > 0 && !typed && !draft.kcal && !draft.grams && !draft.per100

  async function repeat(chosen: Meal) {
    if (saving.current) return
    saving.current = true
    try {
      const eaten = await repeatMeal(chosen, day, draft.time)
      finish()
      showEaten(day, eaten, chosen.kcal)
    } finally {
      saving.current = false
    }
  }

  function finish() {
    clearDraft(initial)
    onClose()
  }

  async function save(event: FormEvent) {
    event.preventDefault()
    if (saving.current) return
    if (isDone) {
      const time = draft.time || openedAt
      // Corrected at the end, with no other food: it is for the ones already registered.
      if (time !== plate.at(-1)!.time) await setMealsTime(plate.map((item) => item.mealId), time)
      return finish()
    }
    const addsMore = ((event.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null)?.value === MORE
    // A second tap would find the fields already empty.
    if (addsMore && isRepeatTap('calories.add-more')) return
    if (draft.byWeight && 'error' in read) {
      setError(read.error)
      return (read.error.field === 'grams' ? gramsField : per100Field).current?.focus()
    }
    if (!draft.byWeight && kcal === null) {
      setError({ field: 'kcal', message: `Digite as calorias, de 0 a ${formatNumber(MAX_KCAL)}.` })
      return kcalField.current?.focus()
    }
    // Inside the tap, so the phone keeps the keyboard open for the next food.
    if (addsMore) nameField.current?.focus()
    saving.current = true
    try {
      const input = { name: draft.name, kcal: kcal ?? 0, weight: draft.byWeight ? weight : null, time: draft.time || openedAt }
      const moved = meal && isDay(draft.day) && draft.day <= today && draft.day !== meal.day ? draft.day : undefined
      if (meal) await updateMeal(meal.id, input, moved)
      const added = meal ? null : await addMeal(day, input)
      if (added) {
        const item = { mealId: added, name: draft.name.trim() || 'Refeição', kcal: weight && draft.byWeight ? kcalByWeight(weight) : input.kcal, time: input.time }
        const items = [...plate, item]
        // The new row may be out of sight, and after some meals there is no XP to show that it was saved.
        if (items.length > 1) showPlateSaved(day, items)
        else showMealSaved(day, { ...item, left: null }, addsMore)
        if (addsMore) {
          setPlate(items)
          // The next one was eaten at the same time.
          return clearDraft({ ...initial, time: draft.time })
        }
      }
      finish()
      if (moved) showToast(`Refeição passada para ${formatDay(moved, today).toLowerCase()}`)
    } finally {
      saving.current = false
    }
  }

  async function remove(id: string) {
    if (saving.current) return
    saving.current = true
    try {
      const undo = await deleteMeal(id)
      finish()
      if (undo) showToast('Refeição excluída', { undo })
    } finally {
      saving.current = false
    }
  }

  function pickRecent(m: Meal) {
    const byWeight = m.weight && {
      byWeight: true,
      grams: decimalText(m.weight.grams),
      per100: decimalText(m.weight.kcalPer100g),
      macros: m.weight.macrosPer100g,
    }
    // Drawn at once, so the field exists and gets the focus inside the tap, which keeps the keyboard open.
    flushSync(() => {
      setDraft({ ...draft, name: m.name, kcal: String(m.kcal), ...byWeight })
      setError(null)
    })
    ;(byWeight ? gramsField : kcalField).current?.focus()
  }

  return (
    <Sheet title={meal ? 'Editar refeição' : 'Registrar refeição'} onClose={onClose}>
      <form onSubmit={save} className="grid gap-4">
        {!meal && day !== today && <p className="font-semibold">Dia: {formatDay(day, today)}</p>}
        {meal && (
          <UnsavedEdits
            value={draft}
            saved={initial}
            onDiscard={() => {
              clearDraft(initial)
              setError(null)
            }}
            onRestore={setDraft}
          />
        )}
        {!meal && (
          <div role="status" className={plate.length ? 'bg-calories text-calories-ink flex items-baseline justify-between gap-3 rounded-2xl px-4 py-3' : 'sr-only'}>
            {plate.length > 0 && (
              <>
                <p className="line-clamp-3 min-w-0 text-sm font-medium break-words">
                  <span className="font-bold">Já registrado:</span> {plate.map((item) => item.name).join(', ')}
                </p>{' '}
                <p className="shrink-0 font-bold tabular-nums">{formatNumber(totalKcal(plate))} kcal</p>
              </>
            )}
          </div>
        )}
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
            ref={nameField}
            label="Nome (opcional)"
            placeholder={draft.byWeight ? 'Ex.: arroz' : 'Refeição'}
            enterKeyHint={pending ? 'next' : 'done'}
            // An edit is nearly always of the amount: the keyboard over the name would only hide it.
            data-autofocus={meal ? undefined : true}
            onKeyDown={(e) => goOnEnter(e, pending)}
            value={draft.name}
            onChange={(e) => setDraft({ ...draft, name: e.target.value })}
          />
          {showsUsual && (
            <>
              <h3 id="usual-meals" className="mt-3 mb-1 text-sm font-semibold">
                Repetir com um toque
              </h3>
              <ul aria-labelledby="usual-meals" className="grid gap-1">
                {usual.map((m) => (
                  <li key={m.id}>
                    <button
                      type="button"
                      className="bg-calories text-calories-ink flex min-h-11 w-full items-center gap-2 rounded-xl px-3.5 py-2 text-left font-medium"
                      onClick={() => repeat(m)}
                    >
                      <RepeatIcon size={18} />
                      <span className="min-w-0 flex-1 truncate">{m.name}</span>{' '}
                      <span className="shrink-0 text-sm tabular-nums">{formatNumber(m.kcal)} kcal</span>
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
          {!draft.byWeight && suggestions.length > 0 && (
            <ul aria-label="Refeições recentes parecidas" className="mt-2 grid gap-1">
              {suggestions.map((m) => (
                <li key={m.id}>
                  <button
                    type="button"
                    className="bg-surface flex min-h-11 w-full items-center justify-between gap-3 rounded-xl px-3.5 py-2 text-left"
                    onClick={() => pickRecent(m)}
                  >
                    <span className="min-w-0 truncate">{m.name}</span>
                    <span className="text-muted shrink-0 text-sm tabular-nums">{formatNumber(m.kcal)} kcal</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {(draft.byWeight || !meal) && (
            <FoodSuggestions
              text={draft}
              besides={draft.byWeight ? undefined : suggestions.map((m) => m.name)}
              onPick={(food) => {
                // The list goes away first, or the field would be scrolled to where it no longer is.
                flushSync(() => {
                  setDraft({ ...draft, ...food, byWeight: true })
                  setError(null)
                })
                focusWeight(gramsField.current)
              }}
            />
          )}
        </div>
        {draft.byWeight && (
          <WeightFields
            text={draft}
            error={error?.field === 'kcal' ? null : error}
            gramsRef={gramsField}
            per100Ref={per100Field}
            onChange={(patch) => {
              setDraft({ ...draft, ...patch })
              setError(null)
            }}
          />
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
              error={error?.field === 'kcal' ? error.message : null}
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
        {meal && (
          <TextField label="Dia" type="date" required max={today} value={draft.day} onChange={(e) => setDraft({ ...draft, day: e.target.value })} />
        )}
        {draft.byWeight && macros && <MacroList macros={macros} label="Macros calculados" />}
        <div className="grid gap-2">
          <Button type="submit">{isDone ? 'Concluir' : 'Salvar'}</Button>
          {!meal && (
            <Button type="submit" value={MORE} variant="secondary" disabled={isDone}>
              Salvar e adicionar outro
            </Button>
          )}
        </div>
        {draft.byWeight && <FoodSource />}
        {meal && (
          <Button variant="ghost" icon={TrashIcon} onClick={() => remove(meal.id)}>
            Excluir refeição
          </Button>
        )}
      </form>
    </Sheet>
  )
}
