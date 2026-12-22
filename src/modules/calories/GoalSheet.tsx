import { useState, type FormEvent } from 'react'
import { Button, Sheet, TextField } from '@/shared/ui'

interface GoalSheetProps {
  title: string
  label: string
  /** Current goal, or null when there is none. */
  goal: number | null
  /** Returns null or zero for an invalid amount. */
  parse: (text: string) => number | null
  invalidMessage: string
  save: (goal: number | null) => Promise<void>
  onClose: () => void
}

export function GoalSheet({ title, label, goal, parse, invalidMessage, save, onClose }: GoalSheetProps) {
  const [text, setText] = useState(goal === null ? '' : String(goal))
  const [error, setError] = useState<string | null>(null)

  async function submit(event: FormEvent) {
    event.preventDefault()
    const next = parse(text)
    if (!next) return setError(invalidMessage)
    await save(next)
    onClose()
  }

  async function remove() {
    await save(null)
    onClose()
  }

  return (
    <Sheet title={title} onClose={onClose}>
      <form onSubmit={submit} className="grid gap-4">
        <TextField
          label={label}
          inputMode="numeric"
          enterKeyHint="done"
          data-autofocus
          value={text}
          error={error}
          onChange={(e) => {
            setText(e.target.value)
            setError(null)
          }}
        />
        <Button type="submit">Salvar meta</Button>
        {goal !== null && (
          <Button variant="ghost" onClick={remove}>
            Remover meta
          </Button>
        )}
      </form>
    </Sheet>
  )
}
