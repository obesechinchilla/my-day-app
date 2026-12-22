import type { FoodWeight } from '@/shared/db'
import { formatNumber } from '@/shared/lib/text'
import { TONES } from '@/shared/ui'
import { kcalByWeight, macrosByWeight, sumFoods } from './data'
import { MacroList } from './MacroList'
import { formatGrams } from './shopping'

/** Calories of a portion, of 100 g and of the whole recipe. */
export function PortionTotals({ portion, ingredients }: { portion: FoodWeight; ingredients: FoodWeight[] }) {
  const macros = macrosByWeight(portion)
  return (
    <section aria-label="Calorias da receita" className={`rounded-card p-4 ${TONES.calories.soft} ${TONES.calories.ink}`}>
      <p>
        <span className="text-ink block text-4xl leading-tight font-extrabold tabular-nums">{formatNumber(kcalByWeight(portion))} kcal</span>{' '}
        <span className="font-medium tabular-nums">por porção de {formatGrams(portion.grams)}</span>
      </p>
      {macros ? (
        <div className="mt-3">
          <MacroList macros={macros} label="Macros por porção" />
        </div>
      ) : (
        <p className="mt-2 text-sm">Sem macros: algum ingrediente foi digitado só com as calorias.</p>
      )}
      <p className="mt-3 text-sm font-medium tabular-nums">
        {formatNumber(portion.kcalPer100g)} kcal em 100 g, {formatNumber(Math.round(sumFoods(ingredients).kcal))} kcal no total
      </p>
    </section>
  )
}
