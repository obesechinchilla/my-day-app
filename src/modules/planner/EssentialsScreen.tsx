import { useState } from 'react'
import type { Essential } from '@/shared/db'
import { addDays, dayToDate, type Day } from '@/shared/lib/dates'
import { plural } from '@/shared/lib/text'
import { useLiveQuery } from '@/shared/lib/useLiveQuery'
import { useToday } from '@/shared/lib/useToday'
import { Button, CheckIcon, EmptyState, IconButton, PageHeader, PencilIcon, PlusIcon } from '@/shared/ui'
import { EssentialSheet } from './EssentialSheet'
import { DAYS_SHOWN, listEssentials, setEssentialDone, type EssentialView } from './essentials'
import { Tabs } from './Tabs'

/** Daily habits, each with its last days, which can still be marked. */
export function EssentialsScreen() {
  const today = useToday()
  const views = useLiveQuery(() => listEssentials(today), today)
  const [sheet, setSheet] = useState<{ essential?: Essential } | null>(null)
  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title="Essentials" />
      <Tabs current="essentials" />
      <Button icon={PlusIcon} className="mb-4 w-full" onClick={() => setSheet({})}>
        Novo hábito
      </Button>
      {views?.length === 0 && (
        <EmptyState title="O que não pode faltar no seu dia">Adicione os hábitos essenciais. Eles aparecem em Hoje todos os dias, e um dia sem marcar não vira atraso.</EmptyState>
      )}
      <ul className="grid gap-3">
        {views?.map((view) => (
          <EssentialRow key={view.essential.id} view={view} today={today} onEdit={() => setSheet({ essential: view.essential })} />
        ))}
      </ul>
      {sheet && <EssentialSheet essential={sheet.essential} onClose={() => setSheet(null)} />}
    </div>
  )
}

function EssentialRow({ view: { essential, days }, today, onEdit }: { view: EssentialView; today: Day; onEdit: () => void }) {
  const shown = Array.from({ length: DAYS_SHOWN }, (_, i) => addDays(today, i + 1 - DAYS_SHOWN))
  return (
    <li className="bg-surface rounded-card px-3 pt-2 pb-3">
      <div className="flex items-center gap-2 pl-1">
        <div className="min-w-0 flex-1">
          <h2 className="font-bold break-words">{essential.name}</h2>
          <p className="text-muted text-sm">{plural(days.size, 'dia', 'dias')} nos últimos {DAYS_SHOWN}</p>
        </div>
        <IconButton label={`Editar ${essential.name}`} icon={PencilIcon} onClick={onEdit} />
      </div>
      <div role="group" aria-label={`Dias de ${essential.name}`} className="mt-1 grid grid-cols-4 min-[360px]:grid-cols-7">
        {shown.map((day) => {
          const done = days.has(day)
          const date = dayToDate(day)
          return (
            <button
              key={day}
              type="button"
              aria-pressed={done}
              aria-label={date.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })}
              className="group grid min-h-16 min-w-11 place-items-center content-center gap-1 rounded-xl"
              onClick={() => setEssentialDone(essential.id, day, !done)}
            >
              <span className={`text-xs font-semibold ${day === today ? 'text-ink' : 'text-muted'}`}>{day === today ? 'Hoje' : date.toLocaleDateString('pt-BR', { weekday: 'narrow' })}</span>
              <span
                className={`grid size-8 place-items-center rounded-full border-2 transition-transform group-active:scale-90 ${done ? 'bg-essentials-strong text-on-strong border-transparent' : day === today ? 'border-essentials-strong' : 'border-control'}`}
              >
                {done && <CheckIcon size={18} />}
              </span>
            </button>
          )
        })}
      </div>
    </li>
  )
}
