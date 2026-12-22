import { useRef, useState, type FormEvent } from 'react'
import type { Day } from '@/shared/lib/dates'
import { useDraft } from '@/shared/lib/useDraft'
import { ClockIcon, IconButton, PlusIcon, showToast, TextField } from '@/shared/ui'
import { addTask } from './data'

const EMPTY = { title: '', time: '' }

export function AddTask({ day }: { day: Day }) {
  const [draft, setDraft, clearDraft] = useDraft('planner.new', EMPTY)
  const [showTime, setShowTime] = useState(draft.time !== '')
  const titleRef = useRef<HTMLInputElement>(null)

  async function submit(event: FormEvent) {
    event.preventDefault()
    // Focus inside the tap, so the phone keeps the keyboard open for the next task.
    titleRef.current?.focus()
    if (!draft.title.trim()) return
    // Clear before saving, so a double tap doesn't add twice.
    clearDraft(EMPTY)
    setShowTime(false)
    try {
      await addTask({ ...draft, day })
    } catch {
      setDraft(draft)
      setShowTime(draft.time !== '')
      showToast('Não foi possível salvar a tarefa. Tente de novo.')
    }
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
    </form>
  )
}
