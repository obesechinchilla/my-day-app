import { useRef, useState, type FormEvent } from 'react'
import { today, type Day } from '@/shared/lib/dates'
import { useDraft } from '@/shared/lib/useDraft'
import { ClockIcon, IconButton, PlusIcon, RepeatIcon, showToast, TextField } from '@/shared/ui'
import { addRepeat, addTask } from './data'
import { firstDay, startText } from './repeats'
import { WeekdayPicker } from './WeekdayPicker'

interface Draft {
  title: string
  time: string
  /** Missing in drafts saved before tasks could repeat. */
  weekdays?: number[]
}
const EMPTY: Draft = { title: '', time: '' }

export function AddTask({ day }: { day: Day }) {
  const [draft, setDraft, clearDraft] = useDraft<Draft>('planner.new', EMPTY)
  const [showTime, setShowTime] = useState(draft.time !== '')
  const weekdays = draft.weekdays ?? []
  const [showRepeat, setShowRepeat] = useState(weekdays.length > 0)
  const [needsDay, setNeedsDay] = useState(false)
  const titleRef = useRef<HTMLInputElement>(null)

  async function submit(event: FormEvent) {
    event.preventDefault()
    // Focus inside the tap, so the phone keeps the keyboard open for the next task.
    titleRef.current?.focus()
    if (!draft.title.trim()) return
    if (showRepeat && !weekdays.length) return setNeedsDay(true)
    // Clear before saving, so a double tap doesn't add twice.
    clearDraft(EMPTY)
    setShowTime(false)
    setShowRepeat(false)
    const { title, time } = draft
    try {
      if (weekdays.length) await saveRepeat(title, time)
      else {
        await addTask({ title, time, day })
        // In a long list the new row is out of sight.
        showToast('Tarefa adicionada')
      }
    } catch {
      setDraft(draft)
      setShowTime(draft.time !== '')
      setShowRepeat(weekdays.length > 0)
      showToast('Não foi possível salvar a tarefa. Tente de novo.')
    }
  }

  async function saveRepeat(title: string, time: string) {
    const now = today()
    const start = day < now ? now : day
    await addRepeat({ title, time, day: start }, weekdays)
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
    <form onSubmit={submit} className="mb-4">
      <div className="flex items-center gap-1">
        <TextField
          ref={titleRef}
          label="Nova tarefa"
          hideLabel
          placeholder="Nova tarefa"
          enterKeyHint="done"
          className="flex-1"
          value={draft.title}
          onChange={(e) => setDraft({ ...draft, title: e.target.value })}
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
      {showTime && (
        <TextField
          type="time"
          label="Horário"
          className="mt-2 w-40"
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
    </form>
  )
}
