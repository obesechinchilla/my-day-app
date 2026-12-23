import { useRef, useState, type CSSProperties } from 'react'
import type { GoalAdvance } from '@/shared/db'
import { formatDay, toDay } from '@/shared/lib/dates'
import { Link, navigate } from '@/shared/lib/router'
import { formatNumber } from '@/shared/lib/text'
import { useLiveQuery } from '@/shared/lib/useLiveQuery'
import { useToday } from '@/shared/lib/useToday'
import { Button, CheckIcon, EmptyState, IconButton, PageHeader, PencilIcon, PlusIcon, RepeatIcon, Sheet, showToast, TargetIcon, TrophyIcon } from '@/shared/ui'
import { AdvanceSheet } from './AdvanceSheet'
import { GoalCount } from './GoalCount'
import { closeGoal, focusGoal, HORIZONS, listGoals, reopenGoal, unfocusGoal, type AdvanceView, type GoalView } from './goals'
import { GoalSheet } from './GoalSheet'

const BACK = '/planejamento/metas'
const PAGE = 30

export function GoalScreen({ id }: { id: string }) {
  const views = useLiveQuery(listGoals)
  const view = views?.find((v) => v.goal.id === id)
  if (views && view) return <Goal view={view} views={views} />
  return (
    <>
      <PageHeader title="Meta" back={BACK} />
      {views && (
        <EmptyState title="Esta meta não está mais aqui">
          <Link to={BACK} className="text-ink inline-flex min-h-11 items-center font-bold underline">
            Ver todas as metas
          </Link>
        </EmptyState>
      )}
    </>
  )
}

function Goal({ view, views }: { view: GoalView; views: GoalView[] }) {
  const { goal, parent, children, advances, total } = view
  const today = useToday()
  const [sheet, setSheet] = useState<'edit' | 'advance' | 'focus' | GoalAdvance | null>(null)
  const [celebrating, setCelebrating] = useState(false)
  const [limit, setLimit] = useState(PAGE)
  const heading = useRef<HTMLHeadingElement>(null)
  /** The button just used goes away, and the focus with it. */
  const focusName = () => heading.current?.focus({ preventScroll: true })
  const isActive = goal.status === 'active'
  const horizon = HORIZONS.find((h) => h.value === goal.horizon)!

  async function close(status: 'achieved' | 'setAside') {
    const undo = await closeGoal(goal.id, status)
    if (!undo) return
    focusName()
    setCelebrating(status === 'achieved')
    showToast(status === 'achieved' ? 'Meta conquistada!' : 'Meta deixada de lado', { undo })
    // The result is at the top.
    window.scrollTo({ top: 0 })
  }

  async function reopen() {
    const undo = await reopenGoal(goal.id)
    if (!undo) return
    focusName()
    showToast('Meta reaberta', { undo })
  }

  async function toggleFocus() {
    if (goal.focused) await unfocusGoal(goal.id)
    else if (!(await focusGoal(goal.id))) setSheet('focus')
  }

  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title="Meta" back={BACK}>
        <IconButton label="Editar meta" icon={PencilIcon} className="-mr-2" onClick={() => setSheet('edit')} />
      </PageHeader>

      {!isActive && (
        <div className="bg-planner text-planner-ink rounded-card relative mb-4 flex items-center gap-3 p-4">
          {goal.status === 'achieved' && (
            <span className="relative shrink-0">
              <TrophyIcon size={32} />
              {celebrating && <Burst />}
            </span>
          )}
          <p className="min-w-0 break-words hyphens-auto">
            <span className="block text-lg font-bold">{goal.status === 'achieved' ? 'Meta conquistada!' : 'Deixada de lado'}</span>
            {goal.closedAt && <span className="block text-sm first-letter:uppercase">{formatDay(toDay(new Date(goal.closedAt)), today)}</span>}
          </p>
        </div>
      )}

      <h2 ref={heading} tabIndex={-1} className="text-2xl leading-tight font-extrabold break-words">{goal.name}</h2>
      <p className="text-muted mt-1">
        {horizon.name} prazo
        {goal.targetDay && `, até ${formatDay(goal.targetDay, today).toLowerCase()}`}
      </p>
      {parent && (
        <Link to={`${BACK}/${parent.id}`} className="inline-flex min-h-11 items-center break-words underline underline-offset-4">
          Parte de {parent.name}
        </Link>
      )}
      <GoalCount view={view} />

      {isActive && (
        <>
          {goal.targetCount !== null && total >= goal.targetCount && (
            <p className="bg-planner text-planner-ink mt-4 rounded-2xl p-4 font-medium">
              Você chegou a {formatNumber(goal.targetCount)}. Se a meta está cumprida, marque como conquistada.
            </p>
          )}
          <Button icon={PlusIcon} className="mt-4 min-h-14 w-full" onClick={() => setSheet('advance')}>
            Registrar avanço
          </Button>
          <div className="mt-2 flex flex-wrap gap-2">
            <Button variant="secondary" icon={TargetIcon} className="grow" onClick={toggleFocus}>
              {goal.focused ? 'Tirar do foco' : 'Pôr em foco'}
            </Button>
            <Button variant="secondary" icon={CheckIcon} className="grow px-3!" onClick={() => close('achieved')}>
              Conquistada
            </Button>
          </div>
        </>
      )}
      {!isActive && (
        <Button variant="secondary" icon={RepeatIcon} className="mt-4 w-full" onClick={reopen}>
          Reabrir meta
        </Button>
      )}

      {children.length > 0 && (
        <section aria-labelledby="goal-parts" className="mt-6">
          <h3 id="goal-parts" className="mb-2 text-lg font-bold">
            Metas menores
          </h3>
          <ul className="bg-surface rounded-card divide-line divide-y">
            {children.map((child) => (
              <li key={child.id}>
                <Link to={`${BACK}/${child.id}`} className="flex min-h-12 items-center gap-2 px-4 py-2 font-medium">
                  <span className="min-w-0 flex-1 break-words">{child.name}</span>
                  {child.status !== 'active' && (
                    <span className="text-muted shrink-0 text-sm">{child.status === 'achieved' ? 'Conquistada' : 'De lado'}</span>
                  )}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="goal-diary" className="mt-6">
        <h3 id="goal-diary" className="mb-2 text-lg font-bold">
          O que você já fez
        </h3>
        {advances.length === 0 ? (
          <EmptyState title="Nenhum avanço ainda">Anote qualquer passo, mesmo pequeno. Tarefas ligadas a esta meta entram aqui ao serem concluídas.</EmptyState>
        ) : (
          <ul className="bg-surface rounded-card divide-line divide-y">
            {advances.slice(0, limit).map((advance) => (
              <AdvanceRow key={advance.id} view={advance} counts={goal.targetCount !== null} today={today} onEdit={setSheet} />
            ))}
          </ul>
        )}
        {advances.length > limit && (
          <Button variant="ghost" className="mt-2 w-full" onClick={() => setLimit(limit + PAGE)}>
            Ver mais
          </Button>
        )}
      </section>

      {isActive && (
        <Button variant="ghost" className="mt-6 w-full" onClick={() => close('setAside')}>
          Deixar de lado
        </Button>
      )}

      {sheet === 'edit' && (
        <GoalSheet goal={goal} views={views} onClose={() => setSheet(null)} onDeleted={() => navigate(BACK, { replace: true })} />
      )}
      {sheet === 'advance' && <AdvanceSheet goal={goal} onClose={() => setSheet(null)} />}
      {sheet === 'focus' && <FocusSheet id={goal.id} views={views} onClose={() => setSheet(null)} />}
      {sheet && typeof sheet === 'object' && <AdvanceSheet goal={goal} advance={sheet} onClose={() => setSheet(null)} />}
    </div>
  )
}

interface AdvanceRowProps {
  view: AdvanceView
  counts: boolean
  today: string
  onEdit: (advance: GoalAdvance) => void
}

function AdvanceRow({ view: { text, amount, day, advance }, counts, today, onEdit }: AdvanceRowProps) {
  const content = (
    <>
      <span className="min-w-0 flex-1">
        <span className="block font-medium break-words">{text}</span>{' '}
        <span className="text-muted block text-sm">
          <span className="inline-block first-letter:uppercase">{formatDay(day, today)}</span>
          {!advance && ', tarefa concluída'}
        </span>
      </span>
      {counts && <span className="shrink-0 font-bold tabular-nums">+{formatNumber(amount)}</span>}
    </>
  )
  const row = 'flex min-h-14 w-full items-center gap-3 px-4 py-2 text-left'
  return (
    <li>
      {advance ? (
        <button type="button" aria-haspopup="dialog" className={row} onClick={() => onEdit(advance)}>
          {content} <span className="sr-only">Editar</span>
        </button>
      ) : (
        <div className={row}>{content}</div>
      )}
    </li>
  )
}

/** Chooses which goal leaves "Hoje" for this one. */
function FocusSheet({ id, views, onClose }: { id: string; views: GoalView[]; onClose: () => void }) {
  return (
    <Sheet title="Qual meta sai do foco?" onClose={onClose}>
      <p className="text-muted mb-3">Três já estão em foco. A que sair continua na lista.</p>
      <ul className="grid gap-2">
        {views
          .filter((v) => v.goal.focused)
          .map(({ goal }) => (
            <li key={goal.id}>
              <Button
                variant="secondary"
                className="w-full break-words"
                onClick={async () => {
                  await focusGoal(id, goal.id)
                  onClose()
                }}
              >
                {goal.name}
              </Button>
            </li>
          ))}
      </ul>
    </Sheet>
  )
}

const COLORS = ['bg-planner-strong', 'bg-calories-strong', 'bg-workout-strong', 'bg-notes-strong']

function Burst() {
  return (
    <span aria-hidden="true" className="pointer-events-none absolute top-1/2 left-1/2 z-20">
      {Array.from({ length: 16 }, (_, i) => (
        <span
          key={i}
          className={`animate-burst absolute size-2.5 rounded-sm ${COLORS[i % COLORS.length]}`}
          style={{ '--turn': `${i * 22.5}deg` } as CSSProperties}
        />
      ))}
    </span>
  )
}
