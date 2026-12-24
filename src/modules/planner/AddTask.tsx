import { useRef, useState, type FormEvent } from 'react'
import type { Goal } from '@/shared/db'
import { addDays, formatDay, isDay, today, type Day } from '@/shared/lib/dates'
import { useDraft } from '@/shared/lib/useDraft'
import { ClockIcon, IconButton, PlusIcon, RepeatIcon, showFailedSave, showToast, TextField } from '@/shared/ui'
import { addRepeat, addTask } from './data'
import { DayChoice } from './DayChoice'
import { GoalSelect } from './GoalSelect'
import { firstDay, startText } from './repeats'
import { WeekdayPicker } from './WeekdayPicker'

interface Draft {
  title: string
  time: string
  /** Missing in drafts saved before tasks could repeat. */
  weekdays?: number[]
  goalId?: string | null
  /** Missing for the day of the screen. */
  day?: string
}
const EMPTY: Draft = { title: '', time: '' }

interface AddTaskProps {
  day: Day
  goals: Goal[]
  /** Offers other days too. Without it, the task is always for `day`. */
  choosesDay?: boolean
  /** It is in a panel, closed by this after saving. */
  onAdded?: () => void
}

export function AddTask({ day, goals, choosesDay = false, onAdded }: AddTaskProps) {
  const [draft, setDraft, clearDraft] = useDraft<Draft>('planner.new', EMPTY)
  const [showTime, setShowTime] = useState(draft.time !== '')
  const weekdays = draft.weekdays ?? []
  const [showRepeat, setShowRepeat] = useState(weekdays.length > 0)
  const [needsDay, setNeedsDay] = useState(false)
  /** The day comes from the date field. In a draft of another day, "Amanhã" may be today by now, or gone. */
  const [otherDay, setOtherDay] = useState(() => isDay(draft.day) && draft.day > addDays(today(), 1))
  const [dayError, setDayError] = useState<string | null>(null)
  const showOther = choosesDay && otherDay
  const target = !choosesDay ? day : otherDay ? (draft.day ?? day) : isDay(draft.day) && draft.day >= today() ? draft.day : day
  const titleRef = useRef<HTMLInputElement>(null)

  async function submit(event: FormEvent) {
    event.preventDefault()
    // Focus inside the tap, so the phone keeps the keyboard open for the next task.
    titleRef.current?.focus()
    if (!draft.title.trim()) return
    if (showRepeat && !weekdays.length) return setNeedsDay(true)
    if (showOther && (!isDay(target) || target < today())) return setDayError('Escolha hoje ou um dia à frente.')
    // Clear before saving, so a double tap doesn't add twice.
    clearDraft(EMPTY)
    setShowTime(false)
    setShowRepeat(false)
    setOtherDay(false)
    const { title, time } = draft
    // It may have been deleted or closed since it was chosen.
    const goalId = goals.find((g) => g.id === draft.goalId)?.id ?? null
    try {
      if (weekdays.length) await saveRepeat(title, time, goalId)
      else {
        await addTask({ title, time, day: target, goalId })
        // In a long list the new row is out of sight.
        showToast(target === day ? 'Tarefa adicionada' : `Tarefa adicionada para ${formatDay(target).toLowerCase()}`)
      }
      onAdded?.()
    } catch {
      setDraft(draft)
      setShowTime(draft.time !== '')
      setShowRepeat(weekdays.length > 0)
      setOtherDay(otherDay)
      showFailedSave()
    }
  }

  async function saveRepeat(title: string, time: string, goalId: string | null) {
    const now = today()
    const start = target < now ? now : target
    await addRepeat({ title, time, day: start, goalId }, weekdays)
    const first = firstDay(weekdays, start)
    // When the new task is not on this screen, say when it comes.
    showToast(first === day ? 'Tarefa adicionada' : startText(weekdays, first, now))
  }

  function toggleRepeat() {
    if (showRepeat) setDraft({ ...draft, weekdays: [] })
    setShowRepeat(!showRepeat)
    setNeedsDay(false)
  }

  function toggleTime() {
    if (showTime) setDraft({ ...draft, time: '' })
    setShowTime(!showTime)
  }

  return (
    <form onSubmit={submit} className={onAdded ? 'mb-2' : 'mb-4'}>
      {/* With large text, the buttons go below the field. */}
      <div className="flex flex-wrap items-center justify-end gap-1">
        <TextField
          ref={titleRef}
          label="Nova tarefa"
          hideLabel
          data-autofocus={onAdded ? true : undefined}
          placeholder="Nova tarefa"
          enterKeyHint="done"
          className="grow basis-32"
          value={draft.title}
          onChange={(e) => {
            const title = e.target.value
            if (title.trim()) return setDraft({ ...draft, title })
            // The day was for the task given up on, not for the next one.
            setDraft({ ...draft, title, day: undefined })
            setOtherDay(false)
            setDayError(null)
          }}
        />
        <IconButton
          label="Definir horário"
          icon={ClockIcon}
          aria-expanded={showTime}
          onClick={toggleTime}
          className={showTime ? 'bg-planner text-planner-ink' : 'text-muted'}
        />
        <IconButton
          label="Repetir"
          icon={RepeatIcon}
          aria-expanded={showRepeat}
          onClick={toggleRepeat}
          className={showRepeat ? 'bg-planner text-planner-ink' : 'text-muted'}
        />
        <IconButton type="submit" label="Adicionar tarefa" icon={PlusIcon} className="bg-planner-strong text-on-strong" />
      </div>
      {choosesDay && draft.title.trim() !== '' && (
        <DayChoice
          day={day}
          value={target}
          other={showOther}
          error={dayError}
          onChange={(value, other) => {
            setDraft({ ...draft, day: value })
            setOtherDay(other)
            setDayError(null)
          }}
        />
      )}
      {showTime && (
        <TextField
          type="time"
          label="Horário"
          className="mt-3 w-40"
          value={draft.time}
          onChange={(e) => setDraft({ ...draft, time: e.target.value })}
        />
      )}
      {showRepeat && (
        <div className="mt-3">
          <WeekdayPicker
            value={weekdays}
            error={needsDay && 'Escolha pelo menos um dia ou toque de novo em Repetir.'}
            onChange={(next) => {
              setDraft({ ...draft, weekdays: next })
              setNeedsDay(false)
            }}
          />
        </div>
      )}
      {goals.length > 0 && (draft.title.trim() !== '' || draft.goalId) && (
        <div className="mt-3">
          <GoalSelect label="Ligar a uma meta" none="Sem meta" goals={goals} value={draft.goalId ?? null} onChange={(goalId) => setDraft({ ...draft, goalId })} />
        </div>
      )}
    </form>
  )
}
