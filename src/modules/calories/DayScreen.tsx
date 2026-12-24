import { useState, useSyncExternalStore } from 'react'
import type { Meal } from '@/shared/db'
import { isDay, nowTime, type Day } from '@/shared/lib/dates'
import { Link, navigate } from '@/shared/lib/router'
import { isRepeatTap } from '@/shared/lib/tapGuard'
import { formatNumber, plural } from '@/shared/lib/text'
import { useLiveQuery } from '@/shared/lib/useLiveQuery'
import { useToday } from '@/shared/lib/useToday'
import {
  BackToToday,
  Button,
  ChevronRightIcon,
  DaySwitcher,
  EmptyState,
  IconButton,
  PageHeader,
  PencilIcon,
  PlusIcon,
  RepeatIcon,
  TONES,
} from '@/shared/ui'
import { getGoal, listMeals, MAX_KCAL, mealKey, mealsForNow, parseKcal, setGoal, totalKcal, totalMacros } from './data'
import { showEaten } from './feedback'
import { GoalBar } from './GoalBar'
import { GoalSheet } from './GoalSheet'
import { MacroList } from './MacroList'
import { MealSheet } from './MealSheet'
import { BatchList } from './BatchList'
import { repeatMeal } from './recipes'
import { Tabs } from './Tabs'
import { WaterSection } from './WaterSection'

const tone = TONES.calories

export function DayScreen({ asked }: { asked?: string }) {
  const today = useToday()
  const day = isDay(asked) && asked <= today ? asked : today
  const meals = useLiveQuery(() => listMeals(day), day)
  // The day is fixed when the panel opens, so midnight does not move a meal being typed.
  const [sheet, setSheet] = useState<{ day: Day; meal?: Meal } | null>(null)

  // Today has no day in the address, so the screen follows midnight.
  const goTo = (next: Day) => navigate(next === today ? '/calorias' : `/calorias/${next}`, { replace: true })

  return (
    <>
      <PageHeader title="Calorias">
        <BackToToday day={day} today={today} onChange={goTo} />
      </PageHeader>
      <Tabs current="day" />
      <DaySwitcher day={day} today={today} max={today} onChange={goTo} />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 lg:grid-rows-[auto_1fr] lg:items-start">
        <div className="grid min-w-0 grid-cols-1 gap-3">
          <DayTotal meals={meals} />
          <Button icon={PlusIcon} onClick={() => setSheet({ day })}>
            Registrar refeição
          </Button>
          <BatchList day={day} />
          <RepeatMeals day={day} />
        </div>
        <section aria-labelledby="day-meals" className="min-w-0 lg:col-start-2 lg:row-span-2">
          <h2 id="day-meals" className="mb-2 text-lg font-bold">
            Refeições
          </h2>
          {meals?.length === 0 && <EmptyState title="Nada registrado neste dia" />}
          <ul className="grid gap-2">
            {meals?.map((meal) => (
              <li key={meal.id}>
                <button
                  type="button"
                  className="bg-surface flex min-h-14 w-full flex-wrap items-center gap-x-3 rounded-2xl px-4 py-2 text-left"
                  onClick={() => setSheet({ day, meal })}
                >
                  <span className="text-muted shrink-0 text-sm tabular-nums">{meal.time}</span>{' '}
                  <span className="min-w-0 grow basis-24 font-medium break-words">
                    {meal.name}{' '}
                    {meal.weight && <span className="text-muted text-sm font-normal">{formatNumber(meal.weight.grams)} g</span>}
                  </span>{' '}
                  <span className="shrink-0 font-bold tabular-nums">{formatNumber(meal.kcal)} kcal</span>{' '}
                  <span className="sr-only">Editar</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
        <div className="min-w-0">
          <WaterSection day={day} />
          <Link to="/calorias/historico" className="bg-surface rounded-card mt-3 flex min-h-14 items-center gap-3 px-4 font-semibold">
            <span className="flex-1">Últimos dias</span>
            <ChevronRightIcon size={18} />
          </Link>
        </div>
      </div>
      {sheet && <MealSheet day={sheet.day} meal={sheet.meal} onClose={() => setSheet(null)} />}
    </>
  )
}

function DayTotal({ meals }: { meals: Meal[] | undefined }) {
  const goal = useLiveQuery(getGoal)
  const [editing, setEditing] = useState(false)
  if (!meals || goal === undefined) return <div aria-hidden="true" className={`rounded-card h-36 ${tone.soft}`} />

  const total = totalKcal(meals)
  const macros = totalMacros(meals)
  return (
    <section aria-label="Total do dia" className={`rounded-card p-4 ${tone.soft} ${tone.ink}`}>
      <div className="flex items-start justify-between gap-2">
        <p className="min-w-0">
          <span className="text-ink block text-5xl leading-tight font-extrabold tabular-nums">{formatNumber(total)}</span>{' '}
          <span className="font-medium tabular-nums">{goal === null ? 'kcal' : `de ${formatNumber(goal)} kcal`}</span>
        </p>
        {goal !== null && <IconButton label="Editar meta" icon={PencilIcon} className="-mt-1 -mr-2" onClick={() => setEditing(true)} />}
      </div>
      {macros && (
        <div className="mt-3">
          <MacroList macros={macros.macros} label="Macros do dia" />
          {macros.missing > 0 && <p className="mt-1 text-sm">Soma só as refeições com macros ({plural(macros.missing, 'fica', 'ficam')} de fora).</p>}
        </div>
      )}
      <div className="mt-3">
        {goal === null ? (
          <Button variant="secondary" onClick={() => setEditing(true)}>
            Definir meta
          </Button>
        ) : (
          <GoalBar total={total} goal={goal} />
        )}
      </div>
      {editing && (
        <GoalSheet
          draftKey="calories.goal"
          title="Meta diária de calorias"
          label="Meta (kcal)"
          goal={goal}
          parse={parseKcal}
          invalidMessage={`Digite um número de 1 a ${formatNumber(MAX_KCAL)}.`}
          save={setGoal}
          onClose={() => setEditing(false)}
        />
      )}
    </section>
  )
}

function subscribeToReturn(notify: () => void) {
  document.addEventListener('visibilitychange', notify)
  return () => document.removeEventListener('visibilitychange', notify)
}
const currentHour = () => nowTime().slice(0, 2)

function RepeatMeals({ day }: { day: Day }) {
  // Chosen again when the app comes back at another hour, e.g. closed at breakfast and opened at lunch.
  const hour = useSyncExternalStore(subscribeToReturn, currentHour)
  const recent = useLiveQuery(() => mealsForNow(6), hour)
  if (!recent?.length) return null
  // By name, not by date: a button must not change place right after a tap.
  const buttons = [...recent].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR') || a.kcal - b.kcal)

  async function repeat(meal: Meal) {
    if (isRepeatTap(`calories.repeat:${mealKey(meal)}`)) return
    showEaten(day, await repeatMeal(meal, day), meal.kcal)
  }

  return (
    <section aria-labelledby="repeat-meals" className="mt-3">
      <h2 id="repeat-meals" className="mb-2 flex items-center gap-2 text-lg font-bold">
        <RepeatIcon size={20} />
        Repetir
      </h2>
      <ul className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,8rem),1fr))] gap-2">
        {buttons.map((meal) => (
          <li key={mealKey(meal)} className="min-w-0">
            <button
              type="button"
              className="bg-surface h-full min-h-16 w-full rounded-2xl px-4 py-2 text-left transition-transform active:scale-[0.98]"
              onClick={() => repeat(meal)}
            >
              <span className="sr-only">Repetir</span>{' '}
              <span className="line-clamp-2 font-semibold break-words">{meal.name}</span>{' '}
              <span className="text-muted block text-sm tabular-nums">{formatNumber(meal.kcal)} kcal</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}
