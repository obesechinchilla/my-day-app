import type { KeyboardEvent, Ref, RefObject } from 'react'
import type { FoodWeight, Macros } from '@/shared/db'
import { decimalText, formatNumber, normalize } from '@/shared/lib/text'
import { useLiveQuery } from '@/shared/lib/useLiveQuery'
import { TextField } from '@/shared/ui'
import { MAX_GRAMS, MAX_KCAL_PER_100G, parseGrams, parseKcalPer100g, recentFoods, type Food } from './data'
import { findFoods } from './findFoods'
import { measuresOf, type Measure } from './measures'
import { MAX_RECIPE_GRAMS } from './recipes'

/** A food being typed. `macros` come with a food of the list. */
export interface FoodText {
  name: string
  grams: string
  per100: string
  macros: Macros | null
}

export interface FoodError {
  field: 'grams' | 'per100'
  message: string
}

/** The weight typed, or the first thing to fix. */
export function readWeight({ grams, per100, macros }: FoodText, maxGrams = MAX_GRAMS): { weight: FoodWeight } | { error: FoodError } {
  const g = parseGrams(grams, maxGrams)
  if (g === null) return { error: { field: 'grams', message: `Digite o peso, até ${formatNumber(maxGrams)} g.` } }
  const kcalPer100g = parseKcalPer100g(per100)
  if (kcalPer100g === null) return { error: { field: 'per100', message: `Digite de 0 a ${formatNumber(MAX_KCAL_PER_100G)}.` } }
  return { weight: { grams: g, kcalPer100g, macrosPer100g: macros } }
}

/** On Enter, goes to `field` instead of saving. Without a field, Enter saves as usual. */
export function goOnEnter(event: KeyboardEvent, field: RefObject<HTMLInputElement | null> | null) {
  if (event.key !== 'Enter' || event.nativeEvent.isComposing || !field) return
  event.preventDefault()
  field.current?.focus()
}

interface FoodSuggestionsProps {
  text: FoodText
  preferRaw?: boolean
  /** Names already offered above, for a meal typed by its total: then the list is shorter and says nothing when empty. */
  besides?: string[]
  onPick: (food: Pick<FoodText, 'name' | 'per100' | 'macros'>) => void
}

/** Foods that match the name. Hides once one is chosen, giving the space to the weight. */
export function FoodSuggestions({ text, preferRaw, besides, onPick }: FoodSuggestionsProps) {
  const own = useLiveQuery(() => recentFoods(50))
  if (!own) return null
  const skipped = new Set(besides?.map(normalize))
  const foods = findFoods(text.name, own, besides ? 3 + skipped.size : 5, preferRaw).filter((f) => !skipped.has(normalize(f.name))).slice(0, besides ? 3 : 5)
  const chosen = foods.some((f) => normalize(f.name) === normalize(text.name) && decimalText(f.kcalPer100g) === text.per100)
  if (chosen) return null
  if (!foods.length) {
    // Two letters rarely say what it is, and with the calories typed there is nothing left to explain.
    if (besides || normalize(text.name).length < 3 || text.per100) return null
    return <p className="text-muted mt-2 text-sm">Não está na lista. Digite as kcal do rótulo e, na próxima vez, este alimento aparece aqui.</p>
  }
  return (
    <ul aria-label={besides ? 'Alimentos por peso' : 'Alimentos parecidos'} className="mt-2 grid gap-1">
      {foods.map((food: Food) => (
        <li key={food.name}>
          <button
            type="button"
            className="bg-surface flex min-h-11 w-full items-center justify-between gap-3 rounded-xl px-3.5 py-2 text-left"
            onClick={() => onPick({ name: food.name, per100: decimalText(food.kcalPer100g), macros: food.macrosPer100g })}
          >
            <span className="min-w-0 break-words">{food.name}</span>
            <span className="text-muted shrink-0 text-sm tabular-nums">{formatNumber(food.kcalPer100g)} kcal{besides && ' em 100 g'}</span>
          </button>
        </li>
      ))}
    </ul>
  )
}

interface WeightFieldsProps {
  text: FoodText
  error: FoodError | null
  gramsRef: Ref<HTMLInputElement>
  per100Ref: Ref<HTMLInputElement>
  onChange: (patch: Partial<FoodText>) => void
}

export function WeightFields({ text, error, gramsRef, per100Ref, onChange }: WeightFieldsProps) {
  const errorIn = (field: FoodError['field']) => (error?.field === field ? error.message : null)
  const measures = measuresOf(text.name)

  /** Adds, so two taps are two units. */
  function add(measure: Measure) {
    const grams = (parseGrams(text.grams, MAX_RECIPE_GRAMS) ?? 0) + measure.grams
    onChange({ grams: decimalText(Math.round(grams * 10) / 10) })
  }

  return (
    <div>
      <div className="grid grid-cols-2 items-start gap-3">
        <TextField
          ref={gramsRef}
          label="Peso (g)"
          // Room for the name of the food above, see focusWeight.
          className="scroll-mt-20"
          inputMode="decimal"
          enterKeyHint="done"
          value={text.grams}
          error={errorIn('grams')}
          onChange={(e) => onChange({ grams: e.target.value })}
        />
        <TextField
          ref={per100Ref}
          label="kcal em 100 g"
          hint="Da lista ou do rótulo"
          inputMode="decimal"
          enterKeyHint="done"
          value={text.per100}
          error={errorIn('per100')}
          // Other calories mean another food, so the macros no longer apply.
          onChange={(e) => onChange({ per100: e.target.value, macros: null })}
        />
      </div>
      {measures.length > 0 && (
        <div role="group" aria-label="Somar ao peso" className="mt-3 flex flex-wrap gap-2">
          {measures.map((measure) => (
            <button
              key={measure.label}
              type="button"
              className="bg-surface min-h-11 rounded-full px-4 text-sm font-semibold tabular-nums transition-transform active:scale-[0.98]"
              onClick={() => add(measure)}
            >
              + {measure.label} <span className="text-muted font-normal">({formatNumber(measure.grams)} g)</span>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

export function FoodSource() {
  return (
    <p className="text-muted text-sm">
      Alimentos: TACO, 4ª edição (NEPA/UNICAMP, 2011) e USDA. Medidas: IBGE (POF 2008-2009), Guia Alimentar (Ministério da Saúde, 2008) e USDA. Os valores variam com a marca, o preparo e o tamanho.
    </p>
  )
}
