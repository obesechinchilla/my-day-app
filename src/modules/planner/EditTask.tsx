import { useState, type FormEvent } from 'react'
import type { Task } from '@/shared/db'
import { formatDay, type Day } from '@/shared/lib/dates'
import { useDraft } from '@/shared/lib/useDraft'
import { Button, Sheet, showToast, TextField, TrashIcon } from '@/shared/ui'
import { deleteTask, updateTask, type TaskFields } from './data'

export function EditTask({ task, today, onClose }: { task: Task; today: Day; onClose: () => void }) {
  // Only what was edited, so an old draft never reverts other changes to the task.
  const [draft, setDraft, clearDraft] = useDraft<Partial<TaskFields>>(`planner.edit.${task.id}`, {})
  const [error, setError] = useState<string | null>(null)
  const fields = { title: task.title, day: task.day, time: task.time, ...draft }

  async function save(event: FormEvent) {
    event.preventDefault()
    if (!fields.title.trim()) return setError('Escreva um título para a tarefa.')
    await updateTask(task.id, fields)
    clearDraft({})
    onClose()
    if (fields.day !== task.day) showToast(`Tarefa movida para ${formatDay(fields.day, today).toLowerCase()}`)
  }

  async function remove() {
    const undo = await deleteTask(task.id)
    clearDraft({})
    onClose()
    showToast('Tarefa excluída', { undo })
  }

  return (
    <Sheet title="Editar tarefa" onClose={onClose}>
      <form onSubmit={save} className="grid gap-4">
        <TextField
          label="Título"
          enterKeyHint="done"
          error={error}
          value={fields.title}
          onChange={(e) => {
            setDraft({ ...draft, title: e.target.value })
            setError(null)
          }}
        />
        <div className="grid grid-cols-2 gap-3">
          <TextField
            type="date"
            label="Dia"
            required
            value={fields.day}
            onChange={(e) => setDraft({ ...draft, day: e.target.value })}
          />
          <TextField
            type="time"
            label="Horário (opcional)"
            value={fields.time ?? ''}
            onChange={(e) => setDraft({ ...draft, time: e.target.value })}
          />
        </div>
        <div className="flex gap-3">
          <Button variant="danger" icon={TrashIcon} onClick={remove}>
            Excluir
          </Button>
          <Button type="submit" className="flex-1">
            Salvar
          </Button>
        </div>
      </form>
    </Sheet>
  )
}
